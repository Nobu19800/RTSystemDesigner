import { useLanguage } from './i18n';
import { useLayoutEffect } from 'react';
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';

import type {
  RTCNodeData,
  RTCDataPort,
  RTCServicePort,
  RTCPort,
} from './rtcTypes';

import './App.css';


export default function RTCNode({
  id,
  data,
  selected,
}: NodeProps) {
  const { t } = useLanguage();

  const rtc =
    data as RTCNodeData;

  const host = rtc.deployment?.host?.trim();

  const updateNodeInternals = useUpdateNodeInternals();
  useLayoutEffect(() => updateNodeInternals(id), [id, host, rtc.moduleKind, rtc.ports, updateNodeInternals]);

  const portPosition = (port: RTCPort): Position => {
    if ((rtc.moduleKind ?? 'rtc') === 'rtc') {
      switch (port.profile?.Position) {
        case 'LEFT': return Position.Left;
        case 'RIGHT': return Position.Right;
        case 'TOP': return Position.Top;
        case 'BOTTOM': return Position.Bottom;
      }
    }
    return port.portType === 'data' && port.direction === 'out' ? Position.Right : Position.Left;
  };

  const sideHandle = (port: RTCPort, type: 'source' | 'target') => {
    const position = portPosition(port);
    if (position === Position.Top || position === Position.Bottom) return null;
    return <Handle id={port.id} type={type} position={position} title={port.name}
      className={port.portType === 'data' ? 'data-handle' : 'service-handle'} />;
  };

  /* =======================================================
   * Data Ports
   * ======================================================= */

  const dataInPorts =
    rtc.ports.filter(
      (
        port
      ): port is RTCDataPort =>
        port.portType === 'data'
        &&
        port.direction === 'in'
    );


  const dataOutPorts =
    rtc.ports.filter(
      (
        port
      ): port is RTCDataPort =>
        port.portType === 'data'
        &&
        port.direction === 'out'
    );


  /* =======================================================
   * Service Ports
   * ======================================================= */

  const servicePorts =
    rtc.ports.filter(
      (
        port
      ): port is RTCServicePort =>
        port.portType === 'service'
    );


  return (

    <div
      className={[
        'rtc-node',
        rtc.moduleKind === 'hakoniwa' ? 'hakoniwa-node' : '',
        rtc.moduleKind === 'ros2' ? 'ros2-node' : '',
        rtc.moduleKind === 'ros1' ? 'ros1-node' : '',
        rtc.moduleKind === 'orin' ? 'orin-node' : '',

        `rtc-state-${rtc.state.toLowerCase()}`,

        selected
          ? 'rtc-node-selected'
          : '',
      ].join(' ')}
    >

      {/* =================================================
          Header
          ================================================= */}

      <div className="rtc-header">

        <div className="rtc-title">
          {rtc.name}{rtc.moduleKind === 'ros1' && ' · ROS 1'}{rtc.moduleKind === 'ros2' && ' · ROS 2'}{rtc.moduleKind === 'orin' && ' · ORiN2'}
        </div>

        <div className="rtc-instance">
          {rtc.instanceName}
        </div>

        {host && (
          <div className="rtc-host" title={host}>
            {t("Host:")} {host}
          </div>
        )}

        <div className="rtc-state">
          {t(rtc.state)}
        </div>

      </div>


      {/* =================================================
          Data Ports
          ================================================= */}

      {
        (
          dataInPorts.length > 0
          ||
          dataOutPorts.length > 0
        )
        &&
        (
          <>
            <div className="rtc-section-title">
              {t("Data Ports")}
            </div>

            <div className="rtc-data-ports">

              {/* InPort */}

              <div className="rtc-port-column">

                {
                  dataInPorts.map(
                    (port) => (

                      <div
                        className="rtc-data-port rtc-in-port"
                        key={port.id}
                      >

                        {sideHandle(port, 'target')}

                        <div className="port-info">

                          <div className="port-name">
                            {port.name}
                          </div>

                          <div className="port-type">
                            {port.dataType}
                          </div>

                        </div>

                      </div>

                    )
                  )
                }

              </div>


              {/* OutPort */}

              <div className="rtc-port-column">

                {
                  dataOutPorts.map(
                    (port) => (

                      <div
                        className="rtc-data-port rtc-out-port"
                        key={port.id}
                      >

                        <div className="port-info">

                          <div className="port-name">
                            {port.name}
                          </div>

                          <div className="port-type">
                            {port.dataType}
                          </div>

                        </div>

                        {sideHandle(port, 'source')}

                      </div>

                    )
                  )
                }

              </div>

            </div>
          </>
        )
      }


      {/* =================================================
          Service Ports
          ================================================= */}

      {
        servicePorts.length > 0
        &&
        (
          <>
            <div className="rtc-section-title">
              {t("Service Ports")}
            </div>

            <div className="rtc-service-ports">

              {
                servicePorts.map(
                  (port) => (

                    <div
                      className="rtc-service-port"
                      key={port.id}
                    >

                      {sideHandle(port, 'source')}

                      {sideHandle(port, 'target')}


                      <div className="service-port-name">
                        {port.rosInterfaceKind ? `${port.rosInterfaceKind}: ${port.name}` : port.name}
                        {rtc.moduleKind === 'orin' && ` · P ×${port.interfaces.length}`}
                      </div>


                      {rtc.moduleKind !== 'orin' && <div className="service-interface-list">

                        {
                          port.interfaces.map(
                            (
                              serviceInterface,
                              index
                            ) => (

                              <div
                                className="service-interface"
                                key={
                                  `${serviceInterface.name}-${index}`
                                }
                              >

                                <span
                                  className={
                                    serviceInterface.polarity ===
                                    'provider'
                                      ? 'interface-provider'
                                      : 'interface-consumer'
                                  }
                                >
                                  {
                                    serviceInterface.polarity ===
                                    'provider'
                                      ? 'P'
                                      : 'C'
                                  }
                                </span>

                                <span className="interface-name">
                                  {serviceInterface.name}
                                </span>

                                <span className="interface-type">
                                  {serviceInterface.interfaceType}
                                </span>

                              </div>

                            )
                          )
                        }

                      </div>}

                    </div>

                  )
                )
              }

            </div>
          </>
        )
      }

      {[Position.Top, Position.Bottom].flatMap(position => {
        const ports = rtc.ports.filter(port => portPosition(port) === position);
        return ports.flatMap((port, index) => {
          const types = port.portType === 'service' ? ['source', 'target'] as const
            : [port.direction === 'in' ? 'target' : 'source'] as const;
          return types.map(type => <Handle key={port.id + type} id={port.id} type={type} position={position}
            title={port.name} style={{ left: `${100 * (index + 1) / (ports.length + 1)}%` }}
            className={port.portType === 'data' ? 'data-handle' : 'service-handle'} />);
        });
      })}
    </div>
  );
}
