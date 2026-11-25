import type { RTCNodeData, RTCPort } from './rtcTypes';
import { callbacks, callbackGeneration } from './rtcProfileOptions';

const namespaces = {
  rtc: 'http://www.openrtp.org/namespaces/rtc',
  rtcExt: 'http://www.openrtp.org/namespaces/rtc_ext',
  rtcDoc: 'http://www.openrtp.org/namespaces/rtc_doc',
  xsi: 'http://www.w3.org/2001/XMLSchema-instance',
};
type Prefix = keyof typeof namespaces;
type Values = Record<string, string>;
const basicFields = {
  'Module Overview': 'description', 'Version *': 'version', 'Vendor *': 'vendor', Category: 'category',
  'Component Type': 'componentType', 'Activity Type': 'activityType', 'Maximum Instances': 'maxInstances',
  'Execution Context': 'executionType', 'Execution Rate (Hz)': 'executionRate', Overview: 'abstract', 'RTC Type': 'componentKind',
};
const documentFields = {
  Overview: 'description', 'Input / Output': 'inout', Algorithm: 'algorithm', References: 'reference',
  'Author / Contact': 'creator', 'License / Terms': 'license',
};
const activityFields = { Overview: 'description', Precondition: 'preCondition', Postcondition: 'postCondition' };
const portFields = {
  'Type Description': 'type', 'Element Count': 'number', Unit: 'unit', Overview: 'description',
  Meaning: 'semantics', 'Production Frequency': 'occerrence', 'Processing Rate': 'operation',
};
const interfaceFields = {
  Overview: 'description', Arguments: 'docArgument', 'Return Value': 'docReturn', Exceptions: 'docException',
  Precondition: 'docPreCondition', Postcondition: 'docPostCondition',
};
const parameterFields = {
  'Data Name': 'dataname', 'Documented Default': 'defaultValue', 'Documented Unit': 'unit',
  'Data Range': 'range', Overview: 'description', 'Constraint Description': 'constraint',
};

function attr(element: Element | undefined, name: string, prefix: Prefix = 'rtc') {
  return element?.getAttributeNS(namespaces[prefix], name) ?? element?.getAttribute(name) ?? '';
}

function children(element: Element | undefined, name: string, prefix: Prefix = 'rtc') {
  return Array.from(element?.children ?? []).filter(child =>
    child.localName === name && (child.namespaceURI === namespaces[prefix] || !child.namespaceURI));
}

function attributes(values: Values | undefined, fields: Values): Values {
  return Object.fromEntries(Object.entries(fields).map(([key, name]) => [name, values?.[key] ?? '']));
}

function fields(element: Element | undefined, mapping: Values, prefix: Prefix = 'rtc'): Values {
  return Object.fromEntries(Object.entries(mapping).map(([key, name]) => [key, attr(element, name, prefix)]));
}

export function serializeRtcProfile(data: RTCNodeData, idlFile: (type: string) => string): string {
  const profile = data.rtcBuilder;
  const basic = profile?.basic;
  const doc = document.implementation.createDocument(namespaces.rtc, 'rtc:RtcProfile');
  const root = doc.documentElement;
  const set = (element: Element, values: Values, prefix: Prefix = 'rtc') => {
    for (const [name, value] of Object.entries(values)) {
      if (value !== '') element.setAttributeNS(namespaces[prefix], prefix + ':' + name, value);
    }
  };
  const add = (parent: Element, name: string, values: Values = {}, prefix: Prefix = 'rtc') => {
    const element = doc.createElementNS(namespaces[prefix], prefix + ':' + name);
    set(element, values, prefix);
    parent.appendChild(element);
    return element;
  };
  for (const [prefix, uri] of Object.entries(namespaces)) root.setAttributeNS('http://www.w3.org/2000/xmlns/', 'xmlns:' + prefix, uri);
  set(root, { version: '0.2', id: ['RTC', basic?.['Vendor *'], basic?.Category, data.name, basic?.['Version *']].join(':') });
  const info = add(root, 'BasicInfo', { name: data.name, ...attributes(basic, basicFields) });
  set(info, { type: 'rtcExt:basic_info_ext' }, 'xsi');
  add(info, 'Doc', attributes(profile?.document, documentFields), 'rtcDoc');
  const actions = add(root, 'Actions');
  for (const name of callbacks) {
    const settings = profile?.activities?.[name];
    const action = add(actions, name[0].toUpperCase() + name.slice(1), {
      implemented: String(callbackGeneration(name, settings?.Generate) === 'ON'),
    });
    set(action, { type: 'rtcDoc:action_status_doc' }, 'xsi');
    add(action, 'Doc', attributes(settings, activityFields), 'rtcDoc');
  }
  const configs = add(root, 'ConfigurationSet');
  for (const config of data.configuration) {
    const settings = config.profile;
    const node = add(configs, 'Configuration', {
      name: config.name, defaultValue: config.value, type: settings?.['Data Type'] ?? '', unit: settings?.Unit ?? '',
    });
    set(node, { type: 'rtcExt:configuration_ext' }, 'xsi');
    set(node, { variableName: settings?.['Variable Name'] ?? '' }, 'rtcExt');
    add(node, 'Doc', attributes(settings, parameterFields), 'rtcDoc');
    for (const [key, name] of [['Widget', '__widget__'], ['Step', '__step__'], ['Constraints', '__constraints__']]) {
      if (settings?.[key]) add(node, 'Properties', { name, value: settings[key] }, 'rtcExt');
    }
  }
  for (const port of data.ports) {
    const settings = port.profile;
    if (port.portType === 'data') {
      const node = add(root, 'DataPorts', { name: port.name, type: port.dataType, portType: port.direction === 'in' ? 'DataInPort' : 'DataOutPort',
        idlFile: settings?.['IDL File'] || idlFile(port.dataType), unit: settings?.Unit ?? '' });
      set(node, { type: 'rtcExt:dataport_ext' }, 'xsi');
      set(node, { position: settings?.Position ?? '', variableName: settings?.['Variable Name'] ?? '' }, 'rtcExt');
      add(node, 'Doc', attributes(settings, portFields), 'rtcDoc');
    } else {
      const node = add(root, 'ServicePorts', { name: port.name });
      set(node, { type: 'rtcExt:serviceport_ext' }, 'xsi');
      set(node, { position: settings?.Position ?? '' }, 'rtcExt');
      add(node, 'Doc', { description: settings?.['Port Overview'] ?? '' }, 'rtcDoc');
      for (const item of port.interfaces) {
        const interfaceNode = add(node, 'ServiceInterface', {
          name: item.name, type: item.interfaceType, idlFile: item.profile?.['IDL File'] || idlFile(item.interfaceType),
          direction: item.polarity === 'provider' ? 'Provided' : 'Required', instanceName: item.profile?.['Instance Name'] ?? '',
        });
        set(interfaceNode, { type: 'rtcExt:serviceinterface_ext' }, 'xsi');
        set(interfaceNode, { variableName: item.profile?.['Variable Name'] ?? '' }, 'rtcExt');
        add(interfaceNode, 'Doc', attributes(item.profile, interfaceFields), 'rtcDoc');
      }
    }
  }
  add(root, 'Language', { kind: basic?.Language || 'C++' });
  if (basic?.Choreonoid) add(root, 'Properties', { name: 'Choreonoid', value: basic.Choreonoid }, 'rtcExt');
  if (profile?.fsm) {
    const fsm = profile.fsm;
    const element = add(root, 'Properties', { name: 'RTSystemDesigner.FSM', value: JSON.stringify(fsm) }, 'rtcExt');
    root.appendChild(element);
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(doc).replace(/></g, '>\n<');
}

export function parseRtcProfile<T extends Pick<RTCNodeData, 'name' | 'ports' | 'configuration' | 'rtcBuilder'>>(xml: string, previous: T): T {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement;
  const [info] = children(root, 'BasicInfo');
  const name = attr(info, 'name');
  if (root.localName !== 'RtcProfile' || doc.querySelector('parsererror') || !name.trim()) {
    throw new Error('RTC.xml must contain a valid RtcProfile and BasicInfo name.');
  }
  const docFields = (element: Element | undefined, mapping: Values) => fields(children(element, 'Doc', 'rtcDoc')[0], mapping, 'rtcDoc');
  const property = (element: Element, name: string) => attr(children(element, 'Properties', 'rtcExt')
    .find(node => attr(node, 'name', 'rtcExt') === name), 'value', 'rtcExt');
  const used = new Set<string>();
  const identifier = (name: string, matches: (port: RTCPort) => boolean) => {
    const prior = previous.ports.find(port => !used.has(port.id) && port.name === name && matches(port));
    const id = prior?.id ?? crypto.randomUUID();
    used.add(id);
    return id;
  };
  const ports: RTCPort[] = [];
  for (const element of children(root, 'DataPorts')) {
    const name = attr(element, 'name');
    const portType = attr(element, 'portType');
    if (!name.trim() || !['DataInPort', 'DataOutPort'].includes(portType)) throw new Error('Invalid DataPort.');
    const direction = portType === 'DataInPort' ? 'in' : 'out';
    ports.push({ id: identifier(name, port => port.portType === 'data' && port.direction === direction), name,
      portType: 'data', direction, dataType: attr(element, 'type'), profile: {
        ...docFields(element, portFields), Position: attr(element, 'position', 'rtcExt'), 'Variable Name': attr(element, 'variableName', 'rtcExt'),
        'IDL File': attr(element, 'idlFile'), Unit: attr(element, 'unit') || docFields(element, portFields).Unit,
      },
    });
  }
  for (const element of children(root, 'ServicePorts')) {
    const name = attr(element, 'name');
    if (!name.trim()) throw new Error('Invalid ServicePort.');
    ports.push({ id: identifier(name, port => port.portType === 'service'), name, portType: 'service',
      profile: { Position: attr(element, 'position', 'rtcExt'), 'Port Overview': docFields(element, { overview: 'description' }).overview },
      interfaces: children(element, 'ServiceInterface').map(item => {
        const direction = attr(item, 'direction');
        if (!['Provided', 'Required'].includes(direction)) throw new Error('Invalid service direction.');
        return {
          name: attr(item, 'name'), interfaceType: attr(item, 'type'), polarity: direction === 'Provided' ? 'provider' : 'consumer',
          profile: {
            ...docFields(item, interfaceFields), 'Instance Name': attr(item, 'instanceName'),
            'Variable Name': attr(item, 'variableName', 'rtcExt'), 'IDL File': attr(item, 'idlFile'),
          },
        };
      }),
    });
  }
  const configuration = children(children(root, 'ConfigurationSet')[0], 'Configuration').map(element => ({
    name: attr(element, 'name'), value: attr(element, 'defaultValue'),
    profile: { ...docFields(element, parameterFields), 'Data Type': attr(element, 'type'), Unit: attr(element, 'unit'),
      'Variable Name': attr(element, 'variableName', 'rtcExt'), Widget: property(element, '__widget__'),
      Step: property(element, '__step__'), Constraints: property(element, '__constraints__') || docFields(element, parameterFields)['Constraint Description'] },
  }));
  const actions = children(root, 'Actions')[0];
  const activities: Record<string, Values> = {};
  for (const name of callbacks) {
    const [action] = children(actions, name[0].toUpperCase() + name.slice(1));
    if (!action) continue;
    const implemented = attr(action, 'implemented');
    activities[name] = { ...docFields(action, activityFields), Generate: implemented ? (['true', '1'].includes(implemented) ? 'ON' : 'OFF') : '' };
  }
  const scxml = property(root, 'RTSystemDesigner.FSM');
  const fsm = scxml ? JSON.parse(scxml) : previous.rtcBuilder?.fsm;
  if (fsm && (typeof fsm !== 'object' || Array.isArray(fsm) ||
    (fsm.scxml !== undefined && typeof fsm.scxml !== 'string'))) throw new Error('Invalid FSM settings.');
  return { ...previous, name, ports, configuration, rtcBuilder: {
    ...previous.rtcBuilder, activities, document: docFields(info, documentFields), fsm,
    basic: { ...fields(info, basicFields), Language: attr(children(root, 'Language')[0], 'kind'),
      Choreonoid: property(root, 'Choreonoid') },
  } };
}
