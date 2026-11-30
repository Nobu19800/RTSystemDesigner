import type { Ros2CatalogParameter, RTCPort } from './rtcTypes';

type Interface = { name: string; dataType?: string };
type CatalogNode = {
  catalogId: string;
  moduleKind: 'ros2';
  package: string;
  executable: string;
  description: string;
  interfaceSummary: string;
  source?: { reviewNote?: string; urls?: string[]; implementationUrl?: string; upstreamSource?: { url?: string } };
  topics: (Interface & { direction: 'input' | 'output' })[];
  servicesAndActions: (Interface & { kind: 'service' | 'action'; role?: 'client' | 'server' })[];
  parameters?: Ros2CatalogParameter[];
  launch: unknown;
};

export function readRos2Catalog(value: unknown): CatalogNode[] {
  const catalog = value as { catalogKind?: string; nodes?: CatalogNode[] } | null;
  if (catalog?.catalogKind !== 'ros2-nodes' || !Array.isArray(catalog.nodes)) {
    throw new Error('ROS 2 カタログ JSON を選択してください。');
  }
  for (const node of catalog.nodes) {
    if (node?.moduleKind !== 'ros2' || typeof node.catalogId !== 'string'
      || typeof node.package !== 'string' || !/^[a-z][a-z0-9_]*$/.test(node.package)
      || typeof node.executable !== 'string' || !/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(node.executable)
      || !Array.isArray(node.topics) || !Array.isArray(node.servicesAndActions)
      || node.topics.some(topic => typeof topic?.name !== 'string'
        || !['input', 'output'].includes(topic.direction))
      || node.servicesAndActions.some(service => typeof service?.name !== 'string'
        || !['service', 'action'].includes(service.kind)
        || (service.role !== undefined && !['client', 'server'].includes(service.role)))
      || (node.parameters !== undefined && (!Array.isArray(node.parameters)
        || node.parameters.some(parameter => typeof parameter?.name !== 'string'
          || typeof parameter.type !== 'string')))) {
      throw new Error('ROS 2 カタログのノード形式が不正です。');
    }
  }
  return catalog.nodes;
}

export function ros2Ports(node: CatalogNode): RTCPort[] {
  return [
    ...node.topics.map((topic, i): RTCPort => ({
      id: `topic-${i + 1}`, name: topic.name, portType: 'data',
      direction: topic.direction === 'input' ? 'in' : 'out', dataType: topic.dataType ?? '',
    })),
    ...node.servicesAndActions.map((service, i): RTCPort => ({
      id: `${service.kind}-${i + 1}`, name: service.name, portType: 'service',
      rosInterfaceKind: service.kind,
      interfaces: [{
        name: service.name, interfaceType: service.dataType ?? '',
        polarity: service.role === 'client' ? 'consumer' : 'provider',
      }],
    })),
  ];
}

export function validRos2Connection(source: RTCPort, target: RTCPort): boolean {
  if (source.portType === 'data' && target.portType === 'data') {
    return source.direction === 'out' && target.direction === 'in'
      && /^[\w]+\/msg\/[\w]+$/.test(source.dataType) && source.dataType === target.dataType;
  }
  if (source.portType !== 'service' || target.portType !== 'service') return false;
  const kind = source.rosInterfaceKind;
  if (!kind || kind !== target.rosInterfaceKind) return false;
  const typePattern = new RegExp(`^\\w+/${kind === 'action' ? 'action' : 'srv'}/\\w+$`);
  return source.interfaces.some(from => from.polarity === 'consumer'
    && typePattern.test(from.interfaceType)
    && target.interfaces.some(to => to.polarity === 'provider' && to.interfaceType === from.interfaceType));
}

export function validRos2Transport(source: RTCPort, target: RTCPort, sourceIsRos: boolean): boolean {
  if (source.portType !== 'data' || target.portType !== 'data'
    || source.direction !== 'out' || target.direction !== 'in') return false;
  const ros = sourceIsRos ? source : target;
  const rtc = sourceIsRos ? target : source;
  const type = (rtc.dataType ?? '').replace(/^IDL:/, '').replace(/:1\.0$/, '').replace('::', '/');
  const numeric: Record<string, string> = {
    Float: 'Float32', Double: 'Float64', Short: 'Int16', Long: 'Int32',
    UShort: 'UInt16', ULong: 'UInt32',
  };
  const match = /^RTC\/Timed(Float|Double|Short|Long|UShort|ULong)(Seq)?$/.exec(type);
  if (match) {
    return ros.dataType === `std_msgs/msg/${numeric[match[1]]}${match[2] ? 'MultiArray' : ''}`;
  }
  const other: Record<string, string> = {
    'RTC/TimedString': 'std_msgs/msg/String',
    'RTC/TimedPoint3D': 'geometry_msgs/msg/PointStamped',
    'RTC/TimedQuaternion': 'geometry_msgs/msg/QuaternionStamped',
    'RTC/TimedVector3D': 'geometry_msgs/msg/Vector3Stamped',
    'RTC/CameraImage': 'sensor_msgs/msg/Image',
  };
  return other[type] === ros.dataType;
}

