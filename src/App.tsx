import { useLanguage } from './i18n';
import {
  useCallback,
  useEffect,
  useState,
  useRef,
} from 'react';

import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  MarkerType,
  ConnectionMode,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';

import '@xyflow/react/dist/style.css';

import RTCNode from './RTCNode';
import RTCProfileXmlEditor from './RTCProfileXmlEditor';
import RTCContainerSettingsEditor from './RTCContainerSettings';
import { readIdl } from './rtcIdl';
import rtcIdlFiles from './rtcIdlFiles.json';
import { Choice, DataTypePicker, Fields, ProfileSettings } from './RTCProfileSettings';
import { positions } from './rtcProfileOptions';
import type { RTCBuilderProfile } from './RTCProfileSettings';
import { catalogRoot, catalogSourceLinks, readHakoniwaCatalog, readOrinCatalog, readRos1Catalog, readRtcCatalog, ros2SourceLinks, rtcCatalogProfileUrl, rtcSourceLinks } from './moduleCatalog';
import { parseRtcProfile } from './rtcProfileXml';
import { dataTypeOptions, rtcServiceInterfaceTypes } from './dataTypes';
import { readRos2Catalog, ros2Ports, validRos2Connection } from './ros2Catalog';

import type {
  RTCNodeData,
  ModuleKind,
  RTCPort,
  RTCServicePort,
  RTCServiceInterface,
  RTCDeployment,
  RTCConf,
  RTCImplementationSpec,
} from './rtcTypes';

import './App.css';


/* =========================================================
 * React Flow Node Types
 * ========================================================= */

const sessionParams = new URLSearchParams(window.location.search);
const localSessionRequested = sessionParams.get('sessionServer') === 'local';
const localSessionPort = Number(sessionParams.get('sessionPort') ?? '5173');
const API_BASE_URL = localSessionRequested
  ? `http://127.0.0.1:${Number.isInteger(localSessionPort) && localSessionPort >= 1 && localSessionPort <= 65535 ? localSessionPort : 5173}`
  : import.meta.env.MODE === 'local-integration'
    ? ''
    : 'https://rt-session-server.rtsystem-designer-web.workers.dev';

const nodeTypes = {
  rtc: RTCNode,
};


/* =========================================================
 * RTC Template
 * ========================================================= */

type RTCTemplate =
  Omit<
    RTCNodeData,
    'instanceName' | 'state'
  > & { repositoryUrl?: string; directoryUrl?: string; rtcXmlUrl?: string; rawRtcXmlUrl?: string };


/* =========================================================
 * Session
 * ========================================================= */

type RTCSession = {
  id?: string;

  name?: string;

  description?: string;

  components: Node[];

  edges?: Edge[];

  createdAt?: string;

  updatedAt?: string;
};


const initialNodes: Node[] = [];

const initialEdges: Edge[] = [];


/* =========================================================
 * Default Deployment
 * ========================================================= */

function createDefaultDeployment():
  RTCDeployment {

  return {
    host: 'localhost',

    executable: '',

    workingDirectory: '',

    arguments: '',

    environment: '',
  };
}


/* =========================================================
 * Default rtc.conf
 * ========================================================= */

function createDefaultRTCConf():
  RTCConf {

  return {
    corbaNameServers: 'localhost',

    managerShutdownAuto: 'NO',
  };
}


/* =========================================================
 * Default Implementation
 * ========================================================= */

function createDefaultImplementation():
  RTCImplementationSpec {

  return {
    summary: '',

    requirements: '',

    constraints: '',

    notes: '',
  };
}


/* =========================================================
 * Service Interface matching
 * ========================================================= */

function findMatchingServiceInterfaces(
  portA: RTCServicePort,
  portB: RTCServicePort,
) {

  const matches: {
    name: string;

    interfaceType: string;

    direction:
      | 'A_TO_B'
      | 'B_TO_A';
  }[] = [];


  /*
   * A Consumer -> B Provider
   */

  for (
    const consumer
    of portA.interfaces
  ) {

    if (
      consumer.polarity !==
      'consumer'
    ) {
      continue;
    }


    for (
      const provider
      of portB.interfaces
    ) {

      if (
        provider.polarity !==
        'provider'
      ) {
        continue;
      }


      if (
        consumer.name ===
          provider.name
        &&
        consumer.interfaceType ===
          provider.interfaceType
      ) {

        matches.push({
          name:
            consumer.name,

          interfaceType:
            consumer.interfaceType,

          direction:
            'A_TO_B',
        });

      }

    }

  }


  /*
   * B Consumer -> A Provider
   */

  for (
    const consumer
    of portB.interfaces
  ) {

    if (
      consumer.polarity !==
      'consumer'
    ) {
      continue;
    }


    for (
      const provider
      of portA.interfaces
    ) {

      if (
        provider.polarity !==
        'provider'
      ) {
        continue;
      }


      if (
        consumer.name ===
          provider.name
        &&
        consumer.interfaceType ===
          provider.interfaceType
      ) {

        matches.push({
          name:
            consumer.name,

          interfaceType:
            consumer.interfaceType,

          direction:
            'B_TO_A',
        });

      }

    }

  }


  return matches;
}


/* =========================================================
 * Find Port
 * ========================================================= */

function findPort(
  nodes: Node[],
  nodeId: string,
  handleId: string,
): RTCPort | undefined {

  const node =
    nodes.find(
      (currentNode) =>
        currentNode.id === nodeId
    );


  if (!node) {
    return undefined;
  }


  const data =
    node.data as RTCNodeData;


  return data.ports.find(
    (port) =>
      port.id === handleId
  );
}


/* =========================================================
 * RTC Editor
 * ========================================================= */

function RTCEditor() {
  const { t, language, setLanguage } = useLanguage();

  /* -------------------------------------------------------
   * React Flow State
   * ------------------------------------------------------- */

  const [
    nodes,
    setNodes,
    onNodesChange,
  ] =
    useNodesState(
      initialNodes
    );


  const [
    edges,
    setEdges,
    onEdgesChange,
  ] =
    useEdgesState(
      initialEdges
    );


  /* -------------------------------------------------------
   * Session
   * ------------------------------------------------------- */

  const [
    sessionId,
    setSessionId,
  ] =
    useState<string | null>(
      null
    );


  const [
    sessionName,
    setSessionName,
  ] =
    useState<string | null>(
      null
    );


  const [
    rtcTemplates,
    setRtcTemplates,
  ] =
    useState<RTCTemplate[]>(
      []
    );


  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const [catalogsByKind, setCatalogsByKind] = useState<Partial<Record<string, RTCTemplate[]>>>({});
  const sampleTemplates = catalogsByKind.openrtm_samples ?? [];
  const rtcIdentity = (template: RTCTemplate) =>
    JSON.stringify([template.name.trim(), template.rtcBuilder?.basic?.Language?.trim().toLowerCase() ?? '']);
  const sampleIdentities = new Set(sampleTemplates.map(rtcIdentity));
  const catalogTemplates = [
    ...(catalogsByKind.rtc ?? []).filter(template => !sampleIdentities.has(rtcIdentity(template))),
    ...sampleTemplates,
    ...(catalogsByKind.hakoniwa ?? []),
    ...(catalogsByKind.ros1 ?? []),
    ...(catalogsByKind.ros2 ?? []),
    ...(catalogsByKind.orin ?? []),
  ];
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogMessage, setCatalogMessage] = useState('');
  const [catalogProfileFallback, setCatalogProfileFallback] = useState<RTCTemplate>();
  const [moduleQuery, setModuleQuery] = useState('');
  const [moduleKindFilter, setModuleKindFilter] = useState<ModuleKind | 'all'>('all');
  const moduleSearchWords = moduleQuery.trim().toLowerCase().split(/\s+/);
  const matchingModules = [...rtcTemplates, ...catalogTemplates].filter(template => {
    if (moduleKindFilter !== 'all' && (template.moduleKind ?? 'rtc') !== moduleKindFilter) return false;
    const text = [template.name, template.ros2?.package, template.orin?.provider, template.rtcBuilder?.basic?.Language].join(' ').toLowerCase();
    return moduleSearchWords.every(word => text.includes(word));
  });
  const [designIdentity, setDesignIdentity] = useState({
    id: 'rtsystem', name: 'RTSystemDesigner', description: '',
  });

  const [
    rtcCount,
    setRtcCount,
  ] =
    useState(1);


  const [
    showRTCDialog,
    setShowRTCDialog,
  ] =
    useState(false);


  const [
    sessionLoading,
    setSessionLoading,
  ] =
    useState(false);


  const [
    sessionError,
    setSessionError,
  ] =
    useState<string | null>(
      null
    );


  /* -------------------------------------------------------
   * Selected RTC
   * ------------------------------------------------------- */

  const [
    selectedNodeId,
    setSelectedNodeId,
  ] =
    useState<string | null>(
      null
    );


  /* -------------------------------------------------------
   * Property Tab
   * ------------------------------------------------------- */

  const [parameterSelection, setParameterSelection] = useState<{ nodeId: string | null; index: number }>();
  const [portSelection, setPortSelection] = useState<{ nodeId: string | null; portId: string }>();
  const [
    propertyTab,
    setPropertyTab,
  ] =
    useState<
      | 'general'
      | 'deployment'
      | 'configuration'
      | 'ports'
      | 'implementation'
      | 'activity'
      | 'fsm'
      | 'documentation'
      | 'container'
      | 'rtc-xml'
    >(
      'general'
    );


  const {
    screenToFlowPosition,
  } =
    useReactFlow();


  /* =======================================================
   * Selected Node
   * ======================================================= */

  const selectedNode =
    nodes.find(
      (node) =>
        node.id ===
        selectedNodeId
    );


  const selectedRTC =
    selectedNode
      ? selectedNode.data as RTCNodeData
      : null;

  const savedSourceLinks = catalogSourceLinks(selectedRTC?.sourceLinks);
  const currentSourceLinks = catalogSourceLinks(selectedRTC?.catalogId
    ? catalogTemplates.find(template => template.moduleKind === selectedRTC.moduleKind
      && template.catalogId === selectedRTC.catalogId)?.sourceLinks
    : undefined);
  const sourceLinks = selectedRTC?.moduleKind === 'orin' && currentSourceLinks.length
    ? currentSourceLinks
    : savedSourceLinks.length ? savedSourceLinks
      : (selectedRTC?.moduleKind ?? 'rtc') === 'rtc' && selectedRTC
        ? rtcSourceLinks(selectedRTC as RTCTemplate)
        : currentSourceLinks;


  /* =======================================================
   * Session Load
   * ======================================================= */

  useEffect(
    () => {

      const params =
        new URLSearchParams(
          window.location.search
        );


      const id =
        params.get(
          'session'
        );


      if (!id) {

        setSessionId(
          null
        );

        setSessionName(
          null
        );

        setRtcTemplates(
          []
        );

        setSessionError(
          null
        );

        return;
      }


      if (!id) {

        setSessionId(
          null
        );

        setSessionError(
          'Sessionが指定されていません。'
        );

        return;
      }

      setSessionId(
        id
      );


      async function loadSession(
        sessionId: string
        ) {

        try {

          setSessionLoading(
            true
          );

          setSessionError(
            null
          );


          const response =
            await fetch(
              `${API_BASE_URL}/api/sessions/${encodeURIComponent(sessionId)}`
            );


          if (!response.ok) {

            throw new Error(
              `${t("Sessionの取得に失敗しました")} (${response.status})`
            );

          }


          const session:
            RTCSession =
              await response.json();


          if (!Array.isArray(session.components) || !Array.isArray(session.edges)) {
            throw new Error(t("Sessionにcomponentsまたはedgesがありません"));
          }

          // componentsを唯一の保存データとし、追加ダイアログの候補もそこから生成する。
          const templates: RTCTemplate[] = session.components.map(node => {
            const data = node.data as RTCNodeData;
            const { instanceName: _instanceName, state: _state, ...template } = data;
            return {
              ...template,
              moduleKind: template.moduleKind ?? 'rtc',
              ports: Array.isArray(template.ports) ? template.ports : [],
              deployment: template.deployment ?? createDefaultDeployment(),
              rtcConf: template.rtcConf ?? createDefaultRTCConf(),
              configuration: template.configuration ?? [],
              implementation: template.implementation ?? createDefaultImplementation(),
            };
          });
          setRtcTemplates(templates);
          setDesignIdentity({
            id: session.id ?? sessionId,
            name: session.name ?? sessionId,
            description: session.description ?? '',
          });

          setSessionName(
            session.name ??
            id
          );


          /*
           * 保存済みNodes
           */

          if (
            Array.isArray(
              session.components
            )
          ) {

            const loadedNodes =
              session.components.map(
                (node) => {

                  const data =
                    node.data as RTCNodeData;


                  return {

                    ...node,

                    data: {

                      ...data,

                      deployment:
                        data.deployment ??
                        createDefaultDeployment(),

                      rtcConf:
                        data.rtcConf ??
                        createDefaultRTCConf(),

                      configuration:
                        data.configuration ??
                        [],

                      implementation:
                        data.implementation ??
                        createDefaultImplementation(),

                    },

                  };

                }
              );


            setNodes(
              loadedNodes
            );

          }


          /*
           * 保存済みEdges
           */

          if (
            Array.isArray(
              session.edges
            )
          ) {

            setEdges(
              session.edges
            );

          }

        }
        catch (error) {

          console.error(
            error
          );


          if (
            error instanceof Error
          ) {

            setSessionError(
              error.message
            );

          }
          else {

            setSessionError(
              t("Sessionの取得に失敗しました")
            );

          }

        }
        finally {

          setSessionLoading(
            false
          );

        }

      }


      loadSession(
        id
      );

    },

    [
      setNodes,
      setEdges,
    ],
  );


  /* =======================================================
   * Connection Validation
   * ======================================================= */

  const isValidConnection =
    useCallback(
      (
        connection:
          Edge | Connection
      ): boolean => {

        if (
          connection.sourceHandle ==
            null
          ||
          connection.targetHandle ==
            null
        ) {

          return false;

        }


        if (
          connection.source ===
          connection.target
        ) {

          return false;

        }


        const portA =
          findPort(
            nodes,
            connection.source,
            connection.sourceHandle
          );


        const portB =
          findPort(
            nodes,
            connection.target,
            connection.targetHandle
          );


        if (
          !portA ||
          !portB
        ) {

          return false;

        }


        const kindOf = (id: string) => (nodes.find(node => node.id === id)?.data as RTCNodeData)?.moduleKind;
        const sourceKind = kindOf(connection.source);
        const targetKind = kindOf(connection.target);
        if (sourceKind === 'ros1' || targetKind === 'ros1') {
          const otherKind = sourceKind === 'ros1' ? targetKind : sourceKind;
          if (otherKind && otherKind !== 'ros1' && otherKind !== 'rtc') return false;
          return portA.portType === 'data' && portB.portType === 'data'
            && portA.direction === 'out' && portB.direction === 'in'
            && (otherKind !== 'ros1' || (/^\w+\/\w+$/.test(portA.dataType)
              && portA.dataType === portB.dataType));
        }
        if (sourceKind === 'ros2' || targetKind === 'ros2') {
          if (sourceKind === targetKind) return validRos2Connection(portA, portB);
          if (sourceKind === 'hakoniwa' || targetKind === 'hakoniwa') return false;
          // Custom serializers and deserializers are provided at implementation time.
          return portA.portType === 'data' && portB.portType === 'data'
            && portA.direction === 'out' && portB.direction === 'in';
        }

        /*
         * DataPort
         */

        if (
          portA.portType ===
            'data'
          &&
          portB.portType ===
            'data'
        ) {

          return (
            portA.direction ===
              'out'
            &&
            portB.direction ===
              'in'
          );

        }


        /*
         * ServicePort
         */

        if (
          portA.portType ===
            'service'
          &&
          portB.portType ===
            'service'
        ) {

            /*
            * どちらか一方でも
            * Service Interfaceが未設定なら
            * 接続を許可する
            */

            if (
              portA.interfaces.length === 0
              ||
              portB.interfaces.length === 0
            ) {

              return true;
            }

          return (
            findMatchingServiceInterfaces(
              portA,
              portB
            ).length > 0
          );

        }


        return false;

      },

      [nodes],
    );


  /* =======================================================
   * Connect
   * ======================================================= */

  const onConnect =
    useCallback(
      (
        connection:
          Connection
      ) => {

        if (
          !isValidConnection(
            connection
          )
        ) {

          return;

        }


        if (
          connection.sourceHandle ==
            null
          ||
          connection.targetHandle ==
            null
        ) {

          return;

        }


        const portA =
          findPort(
            nodes,
            connection.source,
            connection.sourceHandle
          );


        const portB =
          findPort(
            nodes,
            connection.target,
            connection.targetHandle
          );


        if (
          !portA ||
          !portB
        ) {

          return;

        }


        /*
         * ServicePort
         */

        if (
          portA.portType ===
            'service'
          &&
          portB.portType ===
            'service'
        ) {

          const matches =
            findMatchingServiceInterfaces(
              portA,
              portB
            );


          setEdges(
            (currentEdges) =>
              addEdge(
                {

                  ...connection,

                  data: {

                    connectionType:
                      'service',

                    interfaces:
                      matches,

                  },

                },

                currentEdges
              )
          );


          return;

        }


        /*
         * DataPort
         */

        const sourceKind = (nodes.find(node => node.id === connection.source)?.data as RTCNodeData)?.moduleKind;
        const targetKind = (nodes.find(node => node.id === connection.target)?.data as RTCNodeData)?.moduleKind;
        const ros1Transport = sourceKind === 'ros1' || targetKind === 'ros1';
        const ros2Transport = (sourceKind === 'ros2') !== (targetKind === 'ros2');
        setEdges(
          (currentEdges) =>
            addEdge(
              {

                ...connection,

                markerEnd: {

                  type:
                    MarkerType
                      .ArrowClosed,

                },

                data: {

                  connectionType:
                    'data',
                  ...(ros1Transport ? { transport: 'ros1' } : ros2Transport ? { transport: 'ros2' } : {}),

                },

              },

              currentEdges
            )
        );

      },

      [
        nodes,
        setEdges,
        isValidConnection,
      ],
    );

    /* =======================================================
 * Create New Empty Module
 * ======================================================= */

const createNewModule =
  useCallback(
    () => {

      let number = rtcCount;
      while (nodes.some(node => node.id === `module-${number}`)) number += 1;
      const id = `module-${number}`;


      const position =
        screenToFlowPosition({
          x:
            window.innerWidth /
            2,

          y:
            window.innerHeight /
            2,
        });


      const offset =
        (
          rtcCount % 5
        ) * 20;


      position.x +=
        offset;

      position.y +=
        offset;


      const nodeData:
        RTCNodeData = {

        name:
          'NewModule',

        instanceName:
          id,

        state:
          'INACTIVE',

        ports: [],

        deployment:
          createDefaultDeployment(),


        rtcConf:
          createDefaultRTCConf(),


        configuration:
          [],


        implementation:
          createDefaultImplementation(),

      };


      const newNode:
        Node = {

        id,

        type:
          'rtc',

        position,

        data:
          nodeData,

      };


      setNodes(
        (currentNodes) => [

          ...currentNodes,

          newNode,

        ]
      );


      setRtcCount(
        (count) =>
          count + 1
      );


      /*
       * RTC選択ダイアログを閉じる
       */

      setShowRTCDialog(
        false
      );


      /*
       * 作成直後のモジュールを選択
       */

      setSelectedNodeId(
        id
      );


      /*
       * Generalタブを表示
       */

      setPropertyTab(
        'general'
      );

    },

    [
      nodes,
      rtcCount,
      screenToFlowPosition,
      setNodes,
    ],
  );

  /* =======================================================
   * Add RTC
   * ======================================================= */

  const addRTC =
    useCallback(
      (
        template:
          RTCTemplate
      ) => {

        const prefix = template.moduleKind === 'ros2'
          ? template.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')
          : template.moduleKind === 'orin'
            ? template.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
            : template.name.toLowerCase();
        let number = rtcCount;
        const separator = template.moduleKind === 'ros2' ? '_' : '-';
        while (nodes.some(node => node.id === `${prefix}${separator}${number}`)) number += 1;
        const id = `${prefix}${separator}${number}`;


        const position =
          screenToFlowPosition({

            x:
              window.innerWidth /
              2,

            y:
              window.innerHeight /
              2,

          });


        const offset =
          (
            rtcCount % 5
          ) * 20;


        position.x +=
          offset;

        position.y +=
          offset;


        const nodeData:
          RTCNodeData = {

          ...template,

          instanceName:
            id,

          state:
            'INACTIVE',

          deployment:
            template.deployment ??
            createDefaultDeployment(),

          rtcConf:
            template.rtcConf ??
            createDefaultRTCConf(),

          configuration:
            template.configuration ??
            [],

          implementation:
            template.implementation ??
            createDefaultImplementation(),

        };


        const newNode:
          Node = {

          id,

          type:
            'rtc',

          position,

          data:
            nodeData,

        };


        setNodes(
          (currentNodes) => [

            ...currentNodes,

            newNode,

          ]
        );


        setRtcCount(
          (count) =>
            count + 1
        );


        setShowRTCDialog(
          false
        );


        setSelectedNodeId(
          id
        );


        setPropertyTab(
          'general'
        );

      },

      [
        nodes,
      rtcCount,
        screenToFlowPosition,
        setNodes,
      ],
    );


  /* =======================================================
   * Node Click
   * ======================================================= */

  const onNodeClick =
    useCallback(
      (
        _event:
          React.MouseEvent,

        node:
          Node
      ) => {

        setSelectedNodeId(
          node.id
        );

      },

      [],
    );


  /* =======================================================
   * Pane Click
   * ======================================================= */

  const onPaneClick =
    useCallback(
      () => {

        setSelectedNodeId(
          null
        );

      },

      [],
    );


  /* =======================================================
   * Generic RTC Data Update
   * ======================================================= */

  const updateRTCData =
    useCallback(
      (
        nodeId:
          string,

        updater:
          (
            data:
              RTCNodeData
          ) =>
            RTCNodeData
      ) => {

        setNodes(
          (currentNodes) =>
            currentNodes.map(
              (node) => {

                if (
                  node.id !==
                  nodeId
                ) {

                  return node;

                }


                const data =
                  node.data as RTCNodeData;


                return {

                  ...node,

                  data:
                    updater(
                      data
                    ),

                };

              }
            )
        );

      },

      [setNodes],
    );


    /* =======================================================
 * RTC Type Update
 * ======================================================= */

/* =======================================================
 * RTC Type Update
 * ======================================================= */

const updateRTCType =
  useCallback(
    (
      value:
        string
    ) => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => ({

          ...data,

          name:
            value,

          instanceName:
            `${value}0`,

        })
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );

  /* =======================================================
   * General Update
   * ======================================================= */

  const updateInstanceName =
    useCallback(
      (
        value:
          string
      ) => {

        if (!selectedNodeId) {
          return;
        }


        updateRTCData(
          selectedNodeId,

          (data) => ({

            ...data,

            instanceName:
              value,

          })
        );

      },

      [
        selectedNodeId,
        updateRTCData,
      ],
    );


  /* =======================================================
   * Deployment Update
   * ======================================================= */

  const updateModuleKind = (kind: ModuleKind) => {
    if (!selectedNodeId) return;
    updateRTCData(selectedNodeId, data => ({ ...data, moduleKind: kind }));
  };

  const updateChannelId = (portIndex: number, value: string) => {
    if (!selectedNodeId) return;
    if (value !== '' && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))) return;
    updateRTCData(selectedNodeId, data => ({
      ...data,
      ports: data.ports.map((port, index) =>
        index === portIndex && port.portType === 'data'
          ? { ...port, channelId: value === '' ? undefined : Number(value) }
          : port
      ),
    }));
  };

  const selectedParameterIndex = parameterSelection?.nodeId === selectedNodeId
    ? Math.min(parameterSelection?.index ?? 0, (selectedRTC?.configuration.length ?? 1) - 1) : 0;
  const selectedPortId = (portSelection?.nodeId === selectedNodeId
    ? selectedRTC?.ports.find(port => port.id === portSelection?.portId)?.id : undefined)
    ?? selectedRTC?.ports.at(0)?.id;
  const rtcKind = (selectedRTC?.moduleKind ?? 'rtc') === 'rtc';
  const idlDefinitions = selectedRTC?.rtcBuilder?.idlDefinitions ?? [];
  const idlFile = (type: string) => idlDefinitions.find(item => item.name === type)?.file
    ?? (rtcIdlFiles as Record<string, string>)[type] ?? '';
  const rtcDataTypes = [...new Set([...dataTypeOptions('rtc'), ...idlDefinitions
    .filter(item => item.kind === 'data').map(item => item.name)])].sort();
  const rtcServiceTypes = [...new Set([...rtcServiceInterfaceTypes, ...idlDefinitions
    .filter(item => item.kind === 'service').map(item => item.name)])].sort();

  const updateBuilderProfile = (patch: Partial<RTCBuilderProfile>) => {
    if (!selectedNodeId) return;
    updateRTCData(selectedNodeId, data => ({ ...data, rtcBuilder: { ...data.rtcBuilder, ...patch } }));
  };

  const updatePortProfile = (portId: string, field: string, value: string, interfaceIndex?: number) => {
    if (!selectedNodeId) return;
    updateRTCData(selectedNodeId, data => ({
      ...data,
      ports: data.ports.map(port => {
        if (port.id !== portId) return port;
        if (interfaceIndex === undefined) return { ...port, profile: { ...port.profile, [field]: value } };
        if (port.portType !== 'service') return port;
        return { ...port, interfaces: port.interfaces.map((item, index) => index === interfaceIndex
          ? { ...item, profile: { ...item.profile, [field]: value } } : item) };
      }),
    }));
  };

  const updateConfigurationProfile = (parameterIndex: number, field: string, value: string) => {
    if (!selectedNodeId) return;
    updateRTCData(selectedNodeId, data => ({
      ...data,
      configuration: data.configuration.map((parameter, index) => index === parameterIndex
        ? { ...parameter, profile: { ...parameter.profile, [field]: value } } : parameter),
    }));
  };

  const normalizeNode = (node: Node): Node => {
    const data = node.data as RTCNodeData;
    if (!data || !Array.isArray(data.ports)) throw new Error(t("Invalid node data"));
    return {
      ...node,
      type: 'rtc',
      data: {
        ...data,
        moduleKind: data.moduleKind ?? 'rtc',
        ports: data.ports.map(port => {
          if (port.portType !== 'data') return port;
          const id = port.channelId;
          if (id === undefined || id === null) {
            const { channelId: _unused, ...rest } = port;
            return rest;
          }
          if (!Number.isSafeInteger(Number(id)) || Number(id) < 0) {
            throw new Error(t("Invalid channelId"));
          }
          return { ...port, channelId: Number(id) };
        }),
        deployment: data.deployment ?? createDefaultDeployment(),
        rtcConf: data.rtcConf ?? createDefaultRTCConf(),
        configuration: data.configuration ?? [],
        implementation: data.implementation ?? createDefaultImplementation(),
      },
    };
  };

  const updateRos2 = (field: 'package' | 'executable' | 'namespace' | 'parametersFile', value: string) => {
    if (!selectedNodeId) return;
    updateRTCData(selectedNodeId, data => ({
      ...data,
      ros2: {
        ...(data.ros2 ?? { package: '', executable: '', namespace: '/' }),
        [field]: value,
      },
    }));
  };

  const updateRos2InterfaceKind = (index: number, kind: 'service' | 'action') => {
    if (!selectedNodeId) return;
    updateRTCData(selectedNodeId, data => ({
      ...data,
      ports: data.ports.map((port, i) => i === index && port.portType === 'service'
        ? { ...port, rosInterfaceKind: kind } : port),
    }));
  };

  const loadModuleCatalogs = async () => {
    setCatalogLoading(true);
    setCatalogMessage('');
    setCatalogProfileFallback(undefined);
    const catalogs = [
      { kind: 'rtc', label: 'RTC', read: readRtcCatalog },
      { kind: 'openrtm_samples', label: t("OpenRTM サンプル"), read: readRtcCatalog },
      { kind: 'orin', label: t("ORiN2 Provider"), read: readOrinCatalog },
      { kind: 'hakoniwa', label: t("Hakoniwa Asset"), read: readHakoniwaCatalog },
      { kind: 'ros1', label: 'ROS 1', read: readRos1Catalog },
      { kind: 'ros2', label: 'ROS 2', read: (value: unknown) => readRos2Catalog(value).map(node => ({
        moduleKind: 'ros2' as const, catalogId: node.catalogId, name: node.executable, ports: ros2Ports(node),
        description: node.description,
        sourceLinks: ros2SourceLinks(node.source),
        notes: [node.interfaceSummary, node.source?.reviewNote].filter(Boolean).join('\n\n'),
        ros2: { package: node.package, executable: node.executable, namespace: '/',
          catalogLaunchAvailable: node.launch != null, catalogParameters: node.parameters },
      })) },
    ] as const;
    const results = await Promise.allSettled(catalogs.map(async ({ kind, read }) => {
      const catalogUrl = `${catalogRoot}/${kind}_catalog.json`;
      const local = (kind === 'orin' || kind === 'ros1') && import.meta.env.MODE === 'local-integration'
        ? await fetch(`${import.meta.env.BASE_URL}catalog/${kind}_catalog.json`) : undefined;
      const response = local?.ok ? local : await fetch(catalogUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return read(await response.json()).map(({ description, notes, ...module }) => ({
        ...module,
        deployment: createDefaultDeployment(),
        rtcConf: createDefaultRTCConf(),
        configuration: [],
        implementation: { ...createDefaultImplementation(), summary: description, notes: notes ?? '' },
      }));
    }));
    const loaded: Partial<Record<string, RTCTemplate[]>> = {};
    let loadedCount = 0;
    const failed: string[] = [];
    results.forEach((result, index) => {
      const { kind, label } = catalogs[index];
      if (result.status === 'fulfilled') {
        loaded[kind] = result.value;
        loadedCount += result.value.length;
      } else {
        const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
        failed.push(`${label} (${reason})`);
      }
    });
    setCatalogsByKind(previous => ({ ...previous, ...loaded }));
    setCatalogMessage(failed.length
      ? `${loadedCount} ${t("catalog entries loaded")}. ${t("Failed to load")}: ${failed.join(", ")}`
      : `${loadedCount} ${t("catalog entries loaded")}.`);
    setCatalogLoading(false);
  };

  const addCatalogModule = async (template: RTCTemplate) => {
    if (template.moduleKind !== 'rtc' || !catalogTemplates.includes(template)) {
      addRTC(template);
      return;
    }
    setCatalogLoading(true);
    setCatalogProfileFallback(undefined);
    setCatalogMessage(`${t("Loading RTC.xml")}: ${template.name}`);
    try {
      const url = rtcCatalogProfileUrl(template);
      if (!url) throw new Error(t("RTC.xml URL がありません。"));
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const profile = parseRtcProfile(await response.text(), template);
      if (profile.name !== template.name) throw new Error(`${t("RTC.xml module name mismatch")} (${profile.name})`);
      setCatalogMessage('');
      addRTC(profile);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setCatalogMessage(`${t("Failed to load RTC.xml")}: ${template.name} (${t(reason)})`);
      setCatalogProfileFallback(template);
    } finally {
      setCatalogLoading(false);
    }
  };

  const importJson = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== 'object') throw new Error(t("Invalid JSON"));
      const obj = parsed as RTCSession;
      if (!Array.isArray(obj.components) || !Array.isArray(obj.edges)) {
        throw new Error(t("JSON must contain components and edges arrays"));
      }
      const loadedNodes = obj.components.map(normalizeNode);
      setDesignIdentity({ id: obj.id ?? 'rtsystem', name: obj.name ?? 'RTSystemDesigner',
        description: obj.description ?? '' });
      setNodes(loadedNodes);
      setRtcTemplates(loadedNodes.map(node => {
        const { instanceName: _instance, state: _state, ...template } = node.data as RTCNodeData;
        return template;
      }));
      setEdges(obj.edges);
      setSelectedNodeId(null);
      window.alert(t("JSONを読み込みました。"));
    } catch (error) {
      window.alert(`${t("JSON import error")}: ${error instanceof Error ? t(error.message) : String(error)}`);
    }
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ version: 2, ...designIdentity, components: nodes, edges }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rtsystem.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const updateDeployment =
    useCallback(
      (
        field:
          keyof RTCDeployment,

        value:
          string
      ) => {

        if (!selectedNodeId) {
          return;
        }


        updateRTCData(
          selectedNodeId,

          (data) => ({

            ...data,

            deployment: {

              ...data.deployment,

              [field]:
                value,

            },

          })
        );

      },

      [
        selectedNodeId,
        updateRTCData,
      ],
    );


  /* =======================================================
   * rtc.conf Update
   * ======================================================= */

  const updateRTCConf =
    useCallback(
      (
        field:
          keyof RTCConf,

        value:
          string
      ) => {

        if (!selectedNodeId) {
          return;
        }


        updateRTCData(
          selectedNodeId,

          (data) => ({

            ...data,

            rtcConf: {

              ...data.rtcConf,

              [field]:
                value,

            },

          })
        );

      },

      [
        selectedNodeId,
        updateRTCData,
      ],
    );


    /* =======================================================
 * Create Unique Port ID
 * ======================================================= */

function createUniquePortId(
  ports: RTCPort[],
  baseName: string
): string {

  let index =
    1;

  let id =
    `${baseName}${index}`;


  while (
    ports.some(
      (port) =>
        port.id === id
    )
  ) {

    index +=
      1;

    id =
      `${baseName}${index}`;
  }


  return id;
}


/* =======================================================
 * Add Data InPort
 * ======================================================= */

const addDataInPort =
  useCallback(
    () => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const id =
            createUniquePortId(
              data.ports,
              'in'
            );


          const newPort:
            RTCPort = {

            id,

            name:
              id,

            portType:
              'data',

            direction:
              'in',

            dataType:
              '',
          };


          return {
            ...data,

            ports: [
              ...data.ports,
              newPort,
            ],
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Add Data OutPort
 * ======================================================= */

const addDataOutPort =
  useCallback(
    () => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const id =
            createUniquePortId(
              data.ports,
              'out'
            );


          const newPort:
            RTCPort = {

            id,

            name:
              id,

            portType:
              'data',

            direction:
              'out',

            dataType:
              '',
          };


          return {
            ...data,

            ports: [
              ...data.ports,
              newPort,
            ],
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Add ServicePort
 * ======================================================= */

const addServicePort =
  useCallback(
    () => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const id =
            createUniquePortId(
              data.ports,
              'service'
            );


          const newPort:
            RTCServicePort = {

            id,

            name:
              id,

            portType:
              'service',

            interfaces:
              [],
          };


          return {
            ...data,

            ports: [
              ...data.ports,
              newPort,
            ],
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Delete Port
 * ======================================================= */

const deletePort =
  useCallback(
    (
      portIndex:
        number
    ) => {

      if (!selectedNodeId) {
        return;
      }


      const node =
        nodes.find(
          (currentNode) =>
            currentNode.id ===
            selectedNodeId
        );


      if (!node) {
        return;
      }


      const data =
        node.data as
          RTCNodeData;


      const targetPort =
        data.ports[
          portIndex
        ];


      if (!targetPort) {
        return;
      }


      /*
       * Portを削除
       */

      updateRTCData(
        selectedNodeId,

        (currentData) => {

          return {
            ...currentData,

            ports:
              currentData
                .ports
                .filter(
                  (
                    _,
                    index
                  ) =>
                    index !==
                    portIndex
                ),
          };

        }
      );


      /*
       * このPortに接続されていたEdgeも削除
       */

      setEdges(
        (currentEdges) =>
          currentEdges.filter(
            (edge) => {

              const isSource =
                edge.source ===
                  selectedNodeId
                &&
                edge.sourceHandle ===
                  targetPort.id;


              const isTarget =
                edge.target ===
                  selectedNodeId
                &&
                edge.targetHandle ===
                  targetPort.id;


              return (
                !isSource
                &&
                !isTarget
              );

            }
          )
      );

    },

    [
      selectedNodeId,
      nodes,
      updateRTCData,
      setEdges,
    ],
  );

/* =======================================================
 * Data Port Update
 * ======================================================= */

const updateDataPort =
  useCallback(
    (
      portIndex: number,
      field:
        | 'name'
        | 'dataType',
      value: string,
    ) => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const ports =
            data.ports.map(
              (
                port,
                index
              ) => {

                if (
                  index !==
                  portIndex
                ) {
                  return port;
                }


                if (
                  port.portType !==
                  'data'
                ) {
                  return port;
                }


                return {
                  ...port,
                  ...(field === 'dataType' && value !== port.dataType && port.profile
                    ? { profile: { ...port.profile, 'IDL File': '' } } : {}),

                  [field]:
                    value,
                };

              }
            );


          return {
            ...data,

            ports,
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Service Port Name Update
 * ======================================================= */

const updateServicePortName =
  useCallback(
    (
      portIndex:
        number,

      value:
        string
    ) => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const ports =
            data.ports.map(
              (
                port,
                index
              ) => {

                if (
                  index !==
                  portIndex
                ) {
                  return port;
                }


                if (
                  port.portType !==
                  'service'
                ) {
                  return port;
                }


                return {
                  ...port,

                  name:
                    value,
                };

              }
            );


          return {
            ...data,

            ports,
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Add Service Interface
 * ======================================================= */

/* =======================================================
 * Add Service Interface
 * ======================================================= */

const addServiceInterface =
  useCallback(
    (
      portIndex:
        number
    ) => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const ports: RTCPort[] =
            data.ports.map(
              (
                port,
                index
              ): RTCPort => {

                if (
                  index !==
                  portIndex
                ) {
                  return port;
                }


                if (
                  port.portType !==
                  'service'
                ) {
                  return port;
                }


                const newInterface:
                  RTCServiceInterface = {

                  name:
                    '',

                  interfaceType:
                    '',

                  polarity:
                    'consumer',
                };


                return {
                  ...port,

                  interfaces: [
                    ...port.interfaces,
                    newInterface,
                  ],
                };

              }
            );


          return {
            ...data,

            ports,
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Update Service Interface
 * ======================================================= */

/* =======================================================
 * Update Service Interface
 * ======================================================= */

const updateServiceInterface =
  useCallback(
    (
      portIndex:
        number,

      interfaceIndex:
        number,

      field:
        | 'name'
        | 'interfaceType'
        | 'polarity',

      value:
        string
    ) => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const ports: RTCPort[] =
            data.ports.map(
              (
                port,
                index
              ): RTCPort => {

                if (
                  index !==
                  portIndex
                ) {
                  return port;
                }


                if (
                  port.portType !==
                  'service'
                ) {
                  return port;
                }


                const interfaces:
                  RTCServiceInterface[] =
                    port.interfaces.map(
                      (
                        serviceInterface,
                        currentInterfaceIndex
                      ): RTCServiceInterface => {

                        if (
                          currentInterfaceIndex !==
                          interfaceIndex
                        ) {
                          return serviceInterface;
                        }


                        if (
                          field ===
                          'polarity'
                        ) {

                          if (
                            value !==
                            'consumer'
                            &&
                            value !==
                            'provider'
                          ) {
                            return serviceInterface;
                          }


                          return {
                            ...serviceInterface,

                            polarity:
                              value,
                          };

                        }


                        if (
                          field ===
                          'name'
                        ) {

                          return {
                            ...serviceInterface,

                            name:
                              value,
                          };

                        }


                        return {
                          ...serviceInterface,

                          interfaceType:
                            value,
                          ...(value !== serviceInterface.interfaceType && serviceInterface.profile
                            ? { profile: { ...serviceInterface.profile, 'IDL File': '' } } : {}),
                        };

                      }
                    );


                return {
                  ...port,

                  interfaces,
                };

              }
            );


          return {
            ...data,

            ports,
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );


/* =======================================================
 * Delete Service Interface
 * ======================================================= */

const deleteServiceInterface =
  useCallback(
    (
      portIndex:
        number,

      interfaceIndex:
        number
    ) => {

      if (!selectedNodeId) {
        return;
      }


      updateRTCData(
        selectedNodeId,

        (data) => {

          const ports =
            data.ports.map(
              (
                port,
                index
              ) => {

                if (
                  index !==
                  portIndex
                ) {
                  return port;
                }


                if (
                  port.portType !==
                  'service'
                ) {
                  return port;
                }


                return {
                  ...port,

                  interfaces:
                    port.interfaces.filter(
                      (
                        _,
                        currentInterfaceIndex
                      ) =>
                        currentInterfaceIndex !==
                        interfaceIndex
                    ),
                };

              }
            );


          return {
            ...data,

            ports,
          };

        }
      );

    },

    [
      selectedNodeId,
      updateRTCData,
    ],
  );

  /* =======================================================
   * Configuration Update
   * ======================================================= */

/* =======================================================
 * Configuration
 * ======================================================= */

/* Add Configuration */

  const addConfiguration = useCallback(() => {
    if (!selectedNodeId) return;

    updateRTCData(selectedNodeId, (data) => {
      const configuration = data.configuration ?? [];

      let index = 1;
      let name = `config${index}`;

      while (configuration.some((config) => config.name === name)) {
        index++;
        name = `config${index}`;
      }

      return {
        ...data,
        configuration: [
          ...configuration,
          {
            name,
            value: '',
          },
        ],
      };
    });
  }, [selectedNodeId, updateRTCData]);


  /* Update Configuration */

  const updateConfiguration = useCallback(
    (
      index: number,
      field: 'name' | 'value',
      value: string
    ) => {
      if (!selectedNodeId) return;

      updateRTCData(selectedNodeId, (data) => ({
        ...data,
        configuration: data.configuration.map(
          (config, currentIndex) =>
            currentIndex === index
              ? { ...config, [field]: value }
              : config
        ),
      }));
    },
    [selectedNodeId, updateRTCData]
  );


  /* Delete Configuration */

  const deleteConfiguration = useCallback(
    (index: number) => {
      if (!selectedNodeId) return;

      updateRTCData(selectedNodeId, (data) => ({
        ...data,
        configuration: data.configuration.filter(
          (_, currentIndex) => currentIndex !== index
        ),
      }));
    },
    [selectedNodeId, updateRTCData]
  );


  /* =======================================================
   * Implementation Update
   * ======================================================= */

  const updateImplementation =
    useCallback(
      (
        field:
          keyof RTCImplementationSpec,

        value:
          string
      ) => {

        if (!selectedNodeId) {
          return;
        }


        updateRTCData(
          selectedNodeId,

          (data) => ({

            ...data,

            implementation: {

              ...data.implementation,

              [field]:
                value,

            },

          })
        );

      },

      [
        selectedNodeId,
        updateRTCData,
      ],
    );


  /* =======================================================
   * Save Session
   * ======================================================= */

  const saveSession =
    useCallback(
      async () => {

        if (!sessionId) {
          return;
        }

        try {

          const response =
            await fetch(
              `${API_BASE_URL}/api/sessions/${encodeURIComponent(sessionId)}`,
              {
                method:
                  'PUT',

                headers: {
                  'Content-Type':
                    'application/json',
                },

                body:
                  JSON.stringify({
                    name: sessionName ?? sessionId,
                    description: designIdentity.description,
                    components: nodes,
                    edges,
                  }),
              }
            );

          if (!response.ok) {

            throw new Error(
              `${t("保存に失敗しました。")} (${response.status})`
            );

          }

          window.alert(
            t("システム構成を保存しました。")
          );

        }
        catch (error) {

          console.error(
            error
          );

          window.alert(
            t("保存に失敗しました。")
          );

        }

      },

      [
        sessionId,
        designIdentity.description,
        sessionName,
        nodes,
        edges,
      ],
    );


  /* =======================================================
   * Render
   * ======================================================= */

  return (

    <div className="app">


      {/* =================================================
          Header
          ================================================= */}

      <header className="app-header">

        <div>

          <span>
            RTSystem Visual System Designer
          </span>


          {
            sessionName
            &&
            (
              <span className="project-name">

                {' - '}

                {sessionName}

              </span>
            )
          }

        </div>


        <div className="header-buttons">
           <select className="language-select"
             aria-label={t("Language / 言語")} value={language}
             onChange={event => setLanguage(event.target.value === 'ja' ? 'ja' : 'en')}>
             <option value="en" lang="en">English</option>
             <option value="ja" lang="ja">日本語</option>
           </select>
           <input
             ref={jsonFileInputRef}
             type="file"
             accept=".json,application/json"
             style={{ display: 'none' }}
             onChange={event => {
               const file = event.target.files?.[0];
               if (file) void importJson(file);
               event.target.value = '';
             }}
           />
           <button className="add-rtc-button" onClick={() => jsonFileInputRef.current?.click()}>
             {t("JSON読込")}
           </button>
           <button className="add-rtc-button" onClick={exportJson}>
             {t("JSON出力")}
           </button>


          <button
            className="add-rtc-button"

            onClick={
              () =>
                setShowRTCDialog(
                  true
                )
            }

            
          >
            {t("+ モジュール追加")}
          </button>


          <button
            className="add-rtc-button"

            onClick={
              saveSession
            }

            disabled={
              !sessionId
            }
          >
            {t("保存")}
          </button>

          {localSessionRequested && <span title={API_BASE_URL}>{t("ローカルセッション")}</span>}
        </div>

      </header>


      {/* =================================================
          Status
          ================================================= */}

      {
        sessionLoading
        &&
        (
          <div className="catalog-status">

            {t("Sessionを読み込んでいます...")}

          </div>
        )
      }


      {
        sessionError
        &&
        (
          <div className="catalog-error">

            {t(sessionError)}

          </div>
        )
      }


      {
        !sessionLoading
        &&
        !sessionError
        &&
        !sessionId
        &&
        (
          <div className="catalog-status">

            {t("Sessionが指定されていません。")}

          </div>
        )
      }


      {/* =================================================
          Designer Layout
          ================================================= */}

      <div className="designer-layout">


        {/* ===============================================
            React Flow
            =============================================== */}

        <main className="flow-container">

          <ReactFlow

            nodes={
              nodes
            }

            edges={
              edges
            }

            nodeTypes={
              nodeTypes
            }

            onNodesChange={
              onNodesChange
            }

            onEdgesChange={
              onEdgesChange
            }

            onConnect={
              onConnect
            }

            isValidConnection={
              isValidConnection
            }

            onNodeClick={
              onNodeClick
            }

            onPaneClick={
              onPaneClick
            }

            connectionMode={
              ConnectionMode.Loose
            }

            deleteKeyCode={[
              'Delete',
              'Backspace',
            ]}

            fitView
          >

            <Background />

            <Controls />

            <MiniMap />

          </ReactFlow>

        </main>


        {/* ===============================================
            Property Panel
            =============================================== */}

        {
          selectedRTC
          &&
          selectedNode
          &&
          (

            <aside className="property-panel">


              {/* -----------------------------------------
                  Property Header
                  ----------------------------------------- */}

              <div className="property-header">

                <div>

                  <div className="property-title">

                    {selectedRTC.name}

                  </div>


                  <div className="property-subtitle">

                    {selectedRTC.instanceName}

                  </div>

                </div>


                <button
                  className="property-close"

                  onClick={
                    () =>
                      setSelectedNodeId(
                        null
                      )
                  }
                >
                  ×
                </button>

              </div>


              {/* -----------------------------------------
                  Tabs
                  ----------------------------------------- */}

              <div className="property-tabs">

                <button
                  className={
                    propertyTab ===
                    'general'
                      ? 'property-tab active'
                      : 'property-tab'
                  }

                  onClick={
                    () =>
                      setPropertyTab(
                        'general'
                      )
                  }
                >
                  {t("General")}
                </button>


                <button
                  className={
                    propertyTab ===
                    'deployment'
                      ? 'property-tab active'
                      : 'property-tab'
                  }

                  onClick={
                    () =>
                      setPropertyTab(
                        'deployment'
                      )
                  }
                >
                  {t("Deployment")}
                </button>


                <button
                  className={
                    propertyTab ===
                    'configuration'
                      ? 'property-tab active'
                      : 'property-tab'
                  }

                  onClick={
                    () =>
                      setPropertyTab(
                        'configuration'
                      )
                  }
                >
                  {t("RTC Configuration")}
                </button>


                <button
                  className={
                    propertyTab ===
                    'ports'
                      ? 'property-tab active'
                      : 'property-tab'
                  }

                  onClick={
                    () =>
                      setPropertyTab(
                        'ports'
                      )
                  }
                >
                  {t("Ports")}
                </button>


                <button
                  className={
                    propertyTab ===
                    'implementation'
                      ? 'property-tab active'
                      : 'property-tab'
                  }

                  onClick={
                    () =>
                      setPropertyTab(
                        'implementation'
                      )
                  }
                >
                  {t("Implementation")}
                </button>

                {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && <>
                  {([['activity', 'Activity'], ['fsm', 'FSM'], ['documentation', 'Documentation']] as const).map(([tab, label]) =>
                    <button type="button" key={tab} className={propertyTab === tab ? 'property-tab active' : 'property-tab'}
                      onClick={() => setPropertyTab(tab)}>{t(label)}</button>)}
                  <button type="button" className={propertyTab === 'container' ? 'property-tab active' : 'property-tab'}
                    onClick={() => setPropertyTab('container')}>{t("Container")}</button>
                  <button type="button" className={propertyTab === 'rtc-xml' ? 'property-tab active' : 'property-tab'}
                    onClick={() => setPropertyTab('rtc-xml')}>RTC.xml</button>
                </>}
              </div>


              {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && propertyTab === 'container' &&
                <RTCContainerSettingsEditor key={selectedNodeId} name={selectedRTC.name}
                  overview={selectedRTC.rtcBuilder?.basic?.['Module Overview'] ?? ''}
                  settings={selectedRTC.rtcBuilder?.container ?? {}}
                  update={container => updateBuilderProfile({ container })} />}
              {rtcKind && (propertyTab === 'activity' || propertyTab === 'fsm' || propertyTab === 'documentation') &&
                <div className="property-content">
                  <ProfileSettings key={selectedNodeId} section={propertyTab}
                    profile={selectedRTC.rtcBuilder ?? {}} language={selectedRTC.language} update={updateBuilderProfile} />
                </div>}
              {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && propertyTab === 'rtc-xml' &&
                <RTCProfileXmlEditor key={selectedNodeId} data={selectedRTC} idlFile={idlFile} update={next => {
                  if (!selectedNodeId) return;
                  const validPorts = new Set(next.ports.map(port => port.id));
                  const connectedPortRemoved = edges.some(edge =>
                    (edge.source === selectedNodeId && edge.sourceHandle && !validPorts.has(edge.sourceHandle)) ||
                    (edge.target === selectedNodeId && edge.targetHandle && !validPorts.has(edge.targetHandle)));
                  if (connectedPortRemoved) throw new Error(t("Disconnect ports before removing or renaming them in RTC.xml."));
                  updateRTCData(selectedNodeId, () => next);
                }} />}

              {/* =========================================
                  General
                  ========================================= */}

              {
                propertyTab ===
                'general'
                &&
                (

                  <div className="property-content">

                    <label>
                      {t("Module Name")} {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && '*'}
                    </label>

                    <input
                      required={rtcKind}
                      value={
                        selectedRTC.name
                      }

                      onChange={
                        (event) =>
                          updateRTCType(
                            event.target.value
                          )
                      }
                    />


                     <label>{t("Module Kind")}</label>
                     <select
                       value={selectedRTC.moduleKind ?? 'rtc'}
                       onChange={event => updateModuleKind(event.target.value as ModuleKind)}
                     >
                       <option value="rtc">RTC</option>
                       <option value="hakoniwa">{t("Hakoniwa Asset")}</option>
                       <option value="ros1">{t("ROS 1 Node")}</option>
                       <option value="ros2">{t("ROS 2 Node")}</option>
                       <option value="orin">{t("ORiN2 Provider")}</option>
                     </select>

                    {sourceLinks.length > 0 && (
                      <section aria-label={t("Source Links")}>
                        <div className="property-section">{t("Source Links")}</div>
                        <ul className="module-source-links">
                          {sourceLinks.map(link => (
                            <li key={link.url}>
                              <a href={link.url} target="_blank" rel="noopener noreferrer" title={link.url}>
                                {t(link.label)} ({new URL(link.url).hostname})
                              </a>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}

                    {selectedRTC.moduleKind === 'orin' && selectedRTC.ports.some(port =>
                      port.portType === 'service' && port.interfaces.some(item => item.orinOperation || item.orinExecute)) && (
                      <section aria-label={t("ORiN2 Provided Services")}>
                        <div className="property-section">{t("ORiN2 Provided Services")}</div>
                        {selectedRTC.ports.map(port => {
                          if (port.portType !== 'service') return null;
                          const operations = port.interfaces.map(item => item.orinOperation ?? item.orinExecute)
                            .filter(operation => operation !== undefined);
                          if (!operations.length) return null;
                          return (
                            <details key={port.id} open>
                              <summary>{port.name} · {t("Provided")}</summary>
                              <ul>
                                {operations.map(operation => (
                                  <li key={operation.command}>
                                    {(operation.overloads ?? [operation.arguments]).map((parameters, index) => (
                                      <div key={index}>
                                        <code>{operation.command}{operation.memberKind === 'property-get' ? '' : `(${parameters.map(argument =>
                                          `${argument.name}${argument.repeatable ? "..." : ""}${argument.optional ? "?" : ""}: ${argument.type === "unspecified" ? t("Type unspecified") : argument.type}`).join(', ')})`}
                                          {' → '}{operation.dataType === 'unspecified' ? t("Type unspecified") : operation.dataType}
                                          {operation.returnVariant && ` [${operation.returnVariant.arrayLength}; ${operation.returnVariant.wrapper}]`}
                                        </code>
                                      </div>
                                    ))}
                                    {operation.memberKind === 'property-get' && <small>{t("Property getter")}</small>}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          );
                        })}
                      </section>
                    )}

                    {selectedRTC.moduleKind === 'orin' && selectedRTC.orin && (
                      <section aria-label={t("ORiN2 Variables")}>
                        <div className="property-section">{t("ORiN2 Variables")}</div>
                        <p><code>{selectedRTC.orin.provider}</code></p>
                        {[...new Set(selectedRTC.orin.variables.map(variable => variable.object))].map(name => {
                          const variables = selectedRTC.orin?.variables.filter(variable => variable.object === name) ?? [];
                          return (
                            <details key={name} open>
                              <summary>{name} ({variables.length})</summary>
                              <ul>
                                {variables.map(variable => (
                                  <li key={variable.id}>
                                    <code>{variable.variableName}</code>
                                    {' · '}{variable.dataType ?? t("Unavailable")}
                                    {variable.observedLength !== undefined && ` (${variable.observedLength})`}
                                  </li>
                                ))}
                              </ul>
                            </details>
                          );
                        })}
                      </section>
                    )}

                    <label>{t("Instance Name")}</label>

                    <input
                      value={
                        selectedRTC.instanceName
                      }

                      onChange={
                        (event) =>
                          updateInstanceName(
                            event.target.value
                          )
                      }
                    />


                    <label>
                      {t("State")}
                    </label>

                    <input
                      value={
                        selectedRTC.state
                      }

                      readOnly
                    />


                    {selectedRTC.moduleKind === 'ros2' ? (
                      <>
                        <div className="property-section">ROS 2</div>
                        {selectedRTC.ros2?.catalogLaunchAvailable === false
                          && selectedRTC.catalogId === `ros2:${selectedRTC.ros2.package}/${selectedRTC.ros2.executable}`
                          && <p>{t("カタログに起動可能な実行ファイルの登録がありません。")}</p>}
                        {(['package', 'executable', 'namespace', 'parametersFile'] as const).map(field => (
                          <label key={field}>
                            {field}
                            <input value={selectedRTC.ros2?.[field] ?? (field === 'namespace' ? '/' : '')}
                              onChange={event => updateRos2(field, event.target.value)} />
                          </label>
                        ))}
                      </>
                    ) : (
                      <>
                    <div className="property-section">
                      rtc.conf
                    </div>


                    <label>
                      {t("CORBA Name Servers")}
                    </label>

                    <input
                      value={
                        selectedRTC
                          .rtcConf
                          .corbaNameServers
                      }

                      onChange={
                        (event) =>
                          updateRTCConf(
                            'corbaNameServers',
                            event.target.value
                          )
                      }
                    />


                    <label>
                      manager.shutdown_auto
                    </label>

                    <input
                      value={
                        selectedRTC
                          .rtcConf
                          .managerShutdownAuto
                      }

                      onChange={
                        (event) =>
                          updateRTCConf(
                            'managerShutdownAuto',
                            event.target.value
                          )
                      }
                    />

                      </>
                    )}
                    {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' &&
                      <ProfileSettings key={selectedNodeId} section="general"
                        profile={selectedRTC.rtcBuilder ?? {}} language={selectedRTC.language} update={updateBuilderProfile} />}

                  </div>

                )
              }


              {/* =========================================
                  Deployment
                  ========================================= */}

              {
                propertyTab ===
                'deployment'
                &&
                (

                  <div className="property-content">

                    <label>
                      {t("Host")}
                    </label>

                    <input
                      value={
                        selectedRTC
                          .deployment
                          .host
                      }

                      onChange={
                        (event) =>
                          updateDeployment(
                            'host',
                            event.target.value
                          )
                      }
                    />


                    {selectedRTC.moduleKind !== 'ros2' && <>
                    <label>
                      {t("Executable")}
                    </label>

                    <input
                      value={
                        selectedRTC
                          .deployment
                          .executable
                      }

                      onChange={
                        (event) =>
                          updateDeployment(
                            'executable',
                            event.target.value
                          )
                      }
                    />


                    </>}

                    <label>
                      {t("Working Directory")}
                    </label>

                    <input
                      value={
                        selectedRTC
                          .deployment
                          .workingDirectory
                      }

                      onChange={
                        (event) =>
                          updateDeployment(
                            'workingDirectory',
                            event.target.value
                          )
                      }
                    />


                    <label>
                      {t(selectedRTC.moduleKind === "ros2" ? "Arguments (shell-style quoting)" : "Arguments")}
                    </label>

                    <textarea
                      rows={3}

                      value={
                        selectedRTC
                          .deployment
                          .arguments
                      }

                      onChange={
                        (event) =>
                          updateDeployment(
                            'arguments',
                            event.target.value
                          )
                      }
                    />


                    <label>
                      {t("Environment")}
                    </label>

                    <textarea
                      rows={5}

                      placeholder={
                        'PATH=...\nRTC_LOG_LEVEL=INFO'
                      }

                      value={
                        selectedRTC
                          .deployment
                          .environment
                      }

                      onChange={
                        (event) =>
                          updateDeployment(
                            'environment',
                            event.target.value
                          )
                      }
                    />

                  </div>

                )
              }


              {/* =========================================
                Configuration
                ========================================= */}

            {propertyTab === 'configuration' && (
              <div className="property-content">
                {selectedRTC.moduleKind === 'ros2' && !!selectedRTC.ros2?.catalogParameters?.length && (
                  <section>
                    <div className="property-section">{t("カタログの ROS 2 パラメーター")}</div>
                    <p>{t("型と既定値の参照欄です。上書きする値は下の Configuration に追加します。")}</p>
                    <table className="rtc-settings-table">
                      <thead><tr><th scope="col">{t("名前")}</th><th scope="col">{t("型")}</th><th scope="col">{t("既定値")}</th></tr></thead>
                      <tbody>{selectedRTC.ros2.catalogParameters.map(parameter => (
                        <tr key={parameter.name}>
                          <td>{parameter.name}</td><td>{parameter.type}</td>
                          <td>{parameter.default === undefined ? '—' : JSON.stringify(parameter.default)}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </section>
                )}

                {/* Add Configuration */}

                <div className="port-add-section">
                  <div className="property-section">
                    {t("Add Configuration Parameter")}
                  </div>

                  <div className="port-add-buttons">
                    <button
                      type="button"
                      className="small-action-button"
                      onClick={() => {
                        setParameterSelection({ nodeId: selectedNodeId, index: selectedRTC.configuration.length });
                        addConfiguration();
                      }}
                    >
                      {t("+ Configuration")}
                    </button>
                  </div>
                </div>

                {/* Empty Configuration */}

                {selectedRTC.configuration.length === 0 && (
                  <div className="empty-message">
                    {t("Configuration parameterはありません。")}
                  </div>
                )}

                {rtcKind && selectedRTC.configuration.length > 0 && (
                  <table className="rtc-settings-table">
                    <thead><tr><th scope="col">{t("Parameter Name")}</th><th scope="col">{t("Details")}</th></tr></thead>
                    <tbody>{selectedRTC.configuration.map((config, index) => <tr key={index}>
                      <td><input aria-label={`Parameter ${index + 1} Name`} value={config.name}
                        onChange={event => updateConfiguration(index, 'name', event.target.value)} /></td>
                      <td><button type="button" aria-pressed={index === selectedParameterIndex}
                        onClick={() => setParameterSelection({ nodeId: selectedNodeId, index })}>{t("Edit")}</button></td>
                    </tr>)}</tbody>
                  </table>
                )}

                {/* Configuration Parameters */}

                {selectedRTC.configuration.map((config, index) => (!rtcKind || index === selectedParameterIndex) && (
                  <div
                    className="port-property"
                    key={index}
                  >
                    <div className="property-section">
                      {t("Configuration Parameter")}
                    </div>

                    {/* Parameter Name */}

                    <label>
                      {t("Parameter Name")}
                    </label>

                    <input
                      readOnly={rtcKind}
                      value={config.name}
                      onChange={(event) =>
                        updateConfiguration(
                          index,
                          'name',
                          event.target.value
                        )
                      }
                    />

                    {/* Parameter Value */}

                    <label>
                      {t((selectedRTC.moduleKind ?? "rtc") === "rtc" ? "Default Value" : "Parameter Value")}
                    </label>

                    <input
                      value={config.value}
                      onChange={(event) =>
                        updateConfiguration(
                          index,
                          'value',
                          event.target.value
                        )
                      }
                    />

                    {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && <>
                      <Choice label="Data Type" value={config.profile?.['Data Type']}
                        options={['short', 'int', 'long', 'float', 'double', 'string']} editable
                        update={value => updateConfigurationProfile(index, 'Data Type', value)} />
                      <Fields values={config.profile} fields={['Variable Name', 'Unit', 'Constraints']}
                        update={(field, value) => updateConfigurationProfile(index, field, value)} />
                      <Choice label="Widget" value={config.profile?.Widget}
                        options={['text', 'slider', 'spin', 'radio', 'checkbox', 'ordered_list']}
                        update={value => updateConfigurationProfile(index, 'Widget', value)} />
                      <label className="rtc-profile-field">{t("Step")}
                        <input value={config.profile?.Step ?? ''}
                          disabled={config.profile?.Widget !== 'slider' && config.profile?.Widget !== 'spin'}
                          onChange={e => updateConfigurationProfile(index, 'Step', e.target.value)} />
                      </label>
                      <details>
                        <summary>{t("Parameter Documentation")}</summary>
                        <Fields values={config.profile} fields={['Data Name', 'Documented Default', 'Documented Unit', 'Data Range', 'Overview', 'Constraint Description']}
                          multiline={['Overview', 'Constraint Description']}
                          update={(field, value) => updateConfigurationProfile(index, field, value)} />
                      </details>
                    </>}

                    {/* Delete Configuration */}

                    <button
                      type="button"
                      className="delete-port-button"
                      onClick={() => deleteConfiguration(index)}
                    >
                      {t("Configuration削除")}
                    </button>

                  </div>
                ))}

              </div>
            )}


              {/* =========================================
                  Ports
                  ========================================= */}

              {
                propertyTab === 'ports'
                &&
                selectedRTC
                &&
                (

                  <div className="property-content">

                    {/* =====================================
                        Add Port
                        ===================================== */}

                    <div className="port-add-section">
                      <datalist id="data-port-type-options">
                        {dataTypeOptions(selectedRTC.moduleKind).map(type => (
                          <option key={type} value={type} />
                        ))}
                      </datalist>
                      {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && (
                        <label className="rtc-profile-field">{t("IDL files (Reload)")}
                          <input type="file" accept=".idl" multiple onChange={async event => {
                            const files = Array.from(event.currentTarget.files ?? []);
                            event.currentTarget.value = '';
                            if (!files.length || !selectedNodeId) return;
                            try {
                              const definitions = (await Promise.all(files.map(async file =>
                                readIdl(await file.text(), file.name)))).flat();
                              updateRTCData(selectedNodeId, data => ({
                                ...data, rtcBuilder: { ...data.rtcBuilder, idlDefinitions: definitions },
                              }));
                            } catch (error) {
                              window.alert(String(error));
                            }
                          }} />
                        </label>
                      )}

                      <div className="property-section">
                        {t("Add Port")}
                      </div>


                      <div className="port-add-buttons">

                        <button
                          type="button"
                          className="small-action-button"
                          onClick={addDataInPort}
                        >
                          {t("+ InPort")}
                        </button>


                        <button
                          type="button"
                          className="small-action-button"
                          onClick={addDataOutPort}
                        >
                          {t("+ OutPort")}
                        </button>


                        <button
                          type="button"
                          className="small-action-button"
                          onClick={addServicePort}
                        >
                          {t("+ ServicePort")}
                        </button>

                      </div>

                    </div>

                    {rtcKind && (['in', 'out', 'service'] as const).map(group => {
                      const ports = selectedRTC.ports.map((port, index) => ({ port, index })).filter(({ port }) =>
                        (port.portType === 'data' ? port.direction : port.portType) === group);
                      if (!ports.length) return null;
                      return <section key={group}>
                        <div className="property-section">{t(group === "service" ? "Service Ports" : group === "in" ? "InPorts" : "OutPorts")}</div>
                        <table className="rtc-settings-table"><tbody>
                          {ports.map(({ port, index }) => <tr key={port.id}>
                            <td>{port.portType === 'data' ? <input aria-label={`${group} port ${index + 1} name`} value={port.name}
                              onChange={event => updateDataPort(index, 'name', event.target.value)} />
                              : <><strong>{port.name}</strong>
                                {port.interfaces.length > 0 && <ul>{port.interfaces.map((item, i) => <li key={i}>{item.name}</li>)}</ul>}
                              </>}</td>
                            <td><button type="button" aria-pressed={port.id === selectedPortId}
                              onClick={() => setPortSelection({ nodeId: selectedNodeId, portId: port.id })}>{t("Edit")}</button></td>
                          </tr>)}
                        </tbody></table>
                      </section>;
                    })}
                    {
                      selectedRTC.ports.map(
                        (
                          port,
                          portIndex
                        ) => (!rtcKind || port.id === selectedPortId) && (

                          <div
                            className="port-property"
                            key={
                              `${port.id}-${portIndex}`
                            }
                          >

                            {/* =====================================
                                DataPort
                                ===================================== */}

                            {
                              port.portType === 'data'
                              &&
                              (
                                <>

                                  <div className="property-section">

                                    {
                                      port.direction === 'in'
                                        ? t("Data InPort")
                                        : t("Data OutPort")
                                    }

                                  </div>


                                  {/* Port Name */}

                                  <label>
                                    {t("Port Name")}
                                  </label>

                                  <input
                                    readOnly={rtcKind}
                                    value={
                                      port.name
                                    }

                                    onChange={
                                      (event) =>
                                        updateDataPort(
                                          portIndex,
                                          'name',
                                          event.target.value
                                        )
                                    }
                                  />


                                  {/* Data Type */}

                                  <label>
                                    {t("Data Type")}
                                  </label>

                                  {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' ? (
                                    <DataTypePicker key={port.id} value={port.dataType} options={rtcDataTypes}
                                      update={value => updateDataPort(portIndex, 'dataType', value)} />
                                  ) : <input
                                    aria-label={`${port.name} Data Type`}
                                    list="data-port-type-options"
                                    placeholder={t("型を選択または入力")}
                                    value={
                                      port.dataType ?? ''
                                    }

                                    onChange={
                                      (event) =>
                                        updateDataPort(
                                          portIndex,
                                          'dataType',
                                          event.target.value
                                        )
                                    }
                                  />}

                                  {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && <>
                                    <label className="rtc-profile-field">{t("IDL File")}<input readOnly value={port.profile?.['IDL File'] || idlFile(port.dataType)} /></label>
                                    <Fields values={port.profile} fields={['Variable Name']}
                                      update={(field, value) => updatePortProfile(port.id, field, value)} />
                                    <Choice label="Position" value={port.profile?.Position ?? (port.direction === 'in' ? 'LEFT' : 'RIGHT')}
                                      options={positions} update={value => updatePortProfile(port.id, 'Position', value)} />
                                    <details>
                                      <summary>{t("Port Documentation")}</summary>
                                      <Fields values={port.profile} fields={['Type Description', 'Element Count', 'Unit', 'Overview', 'Meaning', 'Production Frequency', 'Processing Rate']}
                                        multiline={['Overview', 'Meaning', 'Production Frequency', 'Processing Rate']}
                                        update={(field, value) => updatePortProfile(port.id, field, value)} />
                                    </details>
                                  </>}
                                   {selectedRTC.moduleKind === 'hakoniwa' && (
                                     <>
                                       <label>{t("Channel ID")}</label>
                                       <input
                                         type="number"
                                         min="0"
                                         step="1"
                                         placeholder={t("未指定")}
                                         value={port.channelId ?? ''}
                                         onChange={event => updateChannelId(portIndex, event.target.value)}
                                       />
                                     </>
                                   )}

                                  {/* Direction */}

                                  <div className="port-readonly-info">

                                    {t("Direction:")}
                                    {' '}

                                    {
                                      port.direction === 'in'
                                        ? t("InPort")
                                        : t("OutPort")
                                    }

                                  </div>

                                </>
                              )
                            }


                            {/* =====================================
                                ServicePort
                                ===================================== */}

                            {
                              port.portType === 'service'
                              &&
                              (
                                <>

                                  <div className="property-section">
                                    {t(selectedRTC.moduleKind === "ros2" ? "ROS 2 Service / Action" : "ServicePort")}
                                  </div>
                                  {selectedRTC.moduleKind === 'ros2' && (
                                    <label>
                                      {t("Interface Kind")}
                                      <select value={port.rosInterfaceKind ?? ''} onChange={event =>
                                        updateRos2InterfaceKind(portIndex, event.target.value as 'service' | 'action')}>
                                        <option value="" disabled>{t("Select kind")}</option>
                                        <option value="service">{t("Service")}</option>
                                        <option value="action">{t("Action")}</option>
                                      </select>
                                    </label>
                                  )}


                                  {/* Port Name */}

                                  <label>
                                    {t("Port Name")}
                                  </label>

                                  <input
                                    value={
                                      port.name
                                    }

                                    onChange={
                                      (event) =>
                                        updateServicePortName(
                                          portIndex,
                                          event.target.value
                                        )
                                    }
                                  />


                                  {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && <>
                                    <Choice label="Position" value={port.profile?.Position ?? 'LEFT'} options={positions}
                                      update={value => updatePortProfile(port.id, 'Position', value)} />
                                    <Fields values={port.profile} fields={['Port Overview']} multiline={['Port Overview']}
                                      update={(field, value) => updatePortProfile(port.id, field, value)} />
                                  </>}
                                  {/* =================================
                                      Service Interfaces
                                      ================================= */}

                                  <div
                                    className=
                                      "service-interface-editor-header"
                                  >

                                    <strong>
                                      {t("Service Interfaces")}
                                    </strong>


                                    <button
                                      type="button"

                                      className=
                                        "small-action-button"

                                      onClick={
                                        () =>
                                          addServiceInterface(
                                            portIndex
                                          )
                                      }
                                    >
                                      {t("+ Interface")}
                                    </button>

                                  </div>


                                  {/* Interface未設定 */}

                                  {
                                    port.interfaces.length === 0
                                    &&
                                    (
                                      <div
                                        className=
                                          "port-unconfigured-info"
                                      >
                                        {t("Interface未設定")}
                                      </div>
                                    )
                                  }


                                  {/* =================================
                                      Interfaces
                                      ================================= */}

                                  {
                                    port.interfaces.map(
                                      (
                                        serviceInterface,
                                        interfaceIndex
                                      ) => (

                                        <div
                                          className=
                                            "service-interface-editor"

                                          key={
                                            `${port.id}-interface-${interfaceIndex}`
                                          }
                                        >

                                          {/* Interface Name */}

                                          <label>
                                            {t("Interface Name")}
                                          </label>

                                          <input
                                            placeholder={t("未指定")}

                                            value={
                                              serviceInterface.name ??
                                              ''
                                            }

                                            onChange={
                                              (event) =>
                                                updateServiceInterface(
                                                  portIndex,
                                                  interfaceIndex,
                                                  'name',
                                                  event.target.value
                                                )
                                            }
                                          />


                                          {/* Interface Type */}

                                          <label>
                                            {t("Interface Type")}
                                          </label>

                                          {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' ? (
                                            <Choice label="IDL Interface" value={serviceInterface.interfaceType} options={rtcServiceTypes}
                                              update={value => updateServiceInterface(portIndex, interfaceIndex, 'interfaceType', value)} />
                                          ) : <input
                                            aria-label={`${serviceInterface.name || port.name} Interface Type`}
                                            placeholder={t("未指定")}
                                            value={
                                              serviceInterface.interfaceType ??
                                              ''
                                            }

                                            onChange={
                                              (event) =>
                                                updateServiceInterface(
                                                  portIndex,
                                                  interfaceIndex,
                                                  'interfaceType',
                                                  event.target.value
                                                )
                                            }
                                          />}


                                          {/* Polarity */}

                                          <label>
                                            {t("Polarity")}
                                          </label>

                                          <select
                                            value={
                                              serviceInterface.polarity
                                            }

                                            onChange={
                                              (event) =>
                                                updateServiceInterface(
                                                  portIndex,
                                                  interfaceIndex,
                                                  'polarity',
                                                  event.target.value
                                                )
                                            }
                                          >

                                            <option value="consumer">
                                              {t((selectedRTC.moduleKind ?? "rtc") === "rtc" ? "Required" : "Consumer")}
                                            </option>

                                            <option value="provider">
                                              {t((selectedRTC.moduleKind ?? "rtc") === "rtc" ? "Provided" : "Provider")}
                                            </option>

                                          </select>


                                          {(selectedRTC.moduleKind ?? 'rtc') === 'rtc' && <>
                                            <label className="rtc-profile-field">{t("IDL File")}<input readOnly value={serviceInterface.profile?.['IDL File'] || idlFile(serviceInterface.interfaceType)} /></label>
                                            <Fields values={serviceInterface.profile} fields={['Instance Name', 'Variable Name']}
                                              update={(field, value) => updatePortProfile(port.id, field, value, interfaceIndex)} />
                                            <details>
                                              <summary>{t("Interface Documentation")}</summary>
                                              <Fields values={serviceInterface.profile} fields={['Overview', 'Arguments', 'Return Value', 'Exceptions', 'Precondition', 'Postcondition']}
                                                multiline={['Overview', 'Arguments', 'Return Value', 'Exceptions', 'Precondition', 'Postcondition']}
                                                update={(field, value) => updatePortProfile(port.id, field, value, interfaceIndex)} />
                                            </details>
                                          </>}

                                          {/* Delete */}

                                          <button
                                            type="button"

                                            className=
                                              "delete-interface-button"

                                            onClick={
                                              () =>
                                                deleteServiceInterface(
                                                  portIndex,
                                                  interfaceIndex
                                                )
                                            }
                                          >
                                            {t("Interface削除")}
                                          </button>

                                        </div>

                                      )
                                    )
                                  }

                                </>
                              )
                            }

                          <button
                          type="button"
                          className="delete-port-button"
                          onClick={
                            () =>
                              deletePort(
                                portIndex
                              )
                          }
                        >
                          {t("Port削除")}
                        </button>


                          </div>

                        )
                      )
                    }

                  </div>

                )
              }


              {/* =========================================
                  Implementation
                  ========================================= */}

              {
                propertyTab ===
                'implementation'
                &&
                (

                  <div className="property-content">

                    <div className="property-section">
                      {t("AI Implementation Instructions")}
                    </div>


                    <label>
                      {t("Summary")}
                    </label>

                    <textarea
                      rows={3}

                      placeholder={
                        t("このRTCで実装する処理の概要を記述します。")
                      }

                      value={
                        selectedRTC
                          .implementation
                          .summary
                      }

                      onChange={
                        (event) =>
                          updateImplementation(
                            'summary',
                            event.target.value
                          )
                      }
                    />


                    <label>
                      {t("Requirements")}
                    </label>

                    <textarea
                      rows={7}

                      placeholder={
                        t("実装しなければならない機能や動作を記述します。")
                      }

                      value={
                        selectedRTC
                          .implementation
                          .requirements
                      }

                      onChange={
                        (event) =>
                          updateImplementation(
                            'requirements',
                            event.target.value
                          )
                      }
                    />


                    <label>
                      {t("Constraints")}
                    </label>

                    <textarea
                      rows={6}

                      placeholder={
                        t("使用するライブラリ、変更してはいけないファイルなどの制約を記述します。")
                      }

                      value={
                        selectedRTC
                          .implementation
                          .constraints
                      }

                      onChange={
                        (event) =>
                          updateImplementation(
                            'constraints',
                            event.target.value
                          )
                      }
                    />


                    <label>
                      {t("Notes")}
                    </label>

                    <textarea
                      rows={6}

                      placeholder={
                        t("生成AIに伝えておきたい補足情報を記述します。")
                      }

                      value={
                        selectedRTC
                          .implementation
                          .notes
                      }

                      onChange={
                        (event) =>
                          updateImplementation(
                            'notes',
                            event.target.value
                          )
                      }
                    />

                  </div>

                )
              }

            </aside>

          )
        }

      </div>


      {/* =================================================
          RTC Selection Dialog
          ================================================= */}

      {
        showRTCDialog
        &&
        (

          <div className="rtc-dialog-overlay">

            <div className="rtc-dialog">

              <div className="rtc-dialog-header">

                <h2>
                  {t("モジュールを選択")}
                </h2>


                <button
                  className="rtc-dialog-close"

                  onClick={
                    () =>
                      setShowRTCDialog(
                        false
                      )
                  }
                >
                  ×
                </button>

              </div>

              <div className="rtc-create-new">
                <button
                  className="rtc-create-new-button"

                  onClick={
                    createNewModule
                  }
                >

                  <div className="rtc-list-name">
                    {t("+ モジュール追加")}
                  </div>


                </button>

              </div>

              <div className="rtc-catalog-search">
                <button className="rtc-create-new-button" disabled={catalogLoading} onClick={loadModuleCatalogs}>
                  {catalogLoading ? t("カタログ取得中…") : t("カタログ読込（RTC・OpenRTM サンプル・箱庭・ROS 2・ORiN2）")}
                </button>
                {catalogMessage && <p role="status">{catalogMessage}</p>}
                {catalogProfileFallback && !catalogLoading && (
                  <button type="button" onClick={() => {
                    addRTC(catalogProfileFallback);
                    setCatalogProfileFallback(undefined);
                  }}>{t("カタログの基本情報だけで追加")}</button>
                )}
                <label htmlFor="module-kind-filter">{t("モジュール種別")}</label>
                <select id="module-kind-filter" value={moduleKindFilter}
                  onChange={event => setModuleKindFilter(event.target.value as ModuleKind | 'all')}>
                  <option value="all">{t("すべて")}</option>
                  <option value="rtc">RTC</option>
                  <option value="ros1">{t("ROS 1 Node")}</option>
                  <option value="ros2">{t("ROS 2 ノード")}</option>
                  <option value="orin">{t("ORiN2 Provider")}</option>
                  <option value="hakoniwa">{t("箱庭アセット")}</option>
                </select>
                <label htmlFor="module-list-search">{t("モジュール候補を絞り込む")}</label>
                <input id="module-list-search" placeholder={t("モジュール名・パッケージ名")}
                  value={moduleQuery} onChange={event => setModuleQuery(event.target.value)} />
              </div>

              <div className="rtc-list">
                {!catalogLoading && matchingModules.length === 0 && <p role="status">{t("条件に一致するモジュールがありません。")}</p>}

                {
                  matchingModules.map(
                    (
                      rtc,
                      index
                    ) => (

                      <button
                        key={
                          `${rtc.name}-${index}`
                        }

                        className="rtc-list-item"
                        disabled={catalogLoading}

                        onClick={
                          () =>
                            void addCatalogModule(
                              rtc
                            )
                        }
                      >

                        <div className="rtc-list-name">

                          {rtc.name}
                          {rtc.moduleKind === 'hakoniwa' && (" · " + t("箱庭アセット"))}
                          {rtc.moduleKind === 'orin' && ` · ${t("ORiN2 Provider")} / ${rtc.orin?.provider ?? ''}`}
                          {rtc.moduleKind === 'ros1' && ' · ROS 1'}
                          {rtc.moduleKind === 'ros2' && ` · ROS 2 / ${rtc.ros2?.package ?? ''}`}

                          {(rtc.moduleKind ?? 'rtc') === 'rtc' && rtc.rtcBuilder?.basic?.Language &&
                            ` · ${rtc.rtcBuilder.basic.Language}`}
                          {sampleTemplates.includes(rtc) && (" · " + t("OpenRTM サンプル"))}
                        </div>


                        <div className="rtc-list-ports">

                          {t("Data:")}
                          {' '}

                          {
                            rtc.ports.filter(
                              (port) =>
                                port.portType ===
                                'data'
                            ).length
                          }


                          {' / '}


                          {t("Service:")}
                          {' '}

                          {
                            rtc.ports.filter(
                              (port) =>
                                port.portType ===
                                'service'
                            ).length
                          }

                        </div>

                      </button>

                    )
                  )
                }

              </div>

            </div>

          </div>

        )
      }

    </div>

  );
}


/* =========================================================
 * App
 * ========================================================= */

export default function App() {

  return (

    <ReactFlowProvider>

      <RTCEditor />

    </ReactFlowProvider>

  );

}
