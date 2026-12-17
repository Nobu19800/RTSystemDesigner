import type { CatalogSourceLink, OrinOperation, RTCServicePort, RTCInstalledLaunch, RTCNodeData, RTCPort } from './rtcTypes';

type CatalogModule = Pick<RTCNodeData, 'moduleKind' | 'name' | 'ports' | 'catalogId' | 'ros2' | 'orin' | 'rtcBuilder' | 'launch' | 'sourceLinks'> & {
  description: string;
  notes?: string;
  repositoryUrl?: string;
  rtcXmlUrl?: string;
  rawRtcXmlUrl?: string;
  moduleId?: string;
  source?: unknown;
};

type RtcEntry = {
  componentName: string;
  description?: string;
  category?: string;
  vendor?: string;
  version?: string;
  language?: string;
  launch?: RTCInstalledLaunch | null;
  source?: unknown;
  repositoryUrl?: string;
  rtcXmlUrl?: string;
  directoryUrl?: string;
  rawRtcXmlUrl?: string;
  dataPorts?: { name: string; portType: string; dataType: string }[];
  servicePorts?: { name: string; interfaces: { name: string; type: string; direction: string }[] }[];
};

type AssetEntry = {
  componentName: string;
  description: string;
  catalogId: string;
  moduleId: string;
  ports: RTCPort[];
  source: unknown;
  catalogReferences?: { path?: string }[];
  evidence?: { sources?: { description?: string }[] };
};

export const catalogRoot = 'https://raw.githubusercontent.com/Nobu19800/RTC-Agent-Tools/main/catalog';

export function readRos1Catalog(value: unknown): CatalogModule[] {
  const catalog = value as { catalogKind?: string; nodes?: {
    catalogId: string; package: string; executable: string; description: string;
    sourceUrl: string; notes: string; topics: { name: string; direction: 'input' | 'output'; dataType: string }[];
  }[] } | null;
  if (catalog?.catalogKind !== 'ros1-nodes' || !Array.isArray(catalog.nodes)) {
    throw new Error('Invalid ROS 1 catalog.');
  }
  return catalog.nodes.map(node => {
    if (!node || typeof node.catalogId !== 'string' || typeof node.package !== 'string'
      || typeof node.executable !== 'string' || !Array.isArray(node.topics)
      || node.topics.some(topic => typeof topic?.name !== 'string'
        || !['input', 'output'].includes(topic.direction)
        || typeof topic.dataType !== 'string' || !/^\w+\/\w+$/.test(topic.dataType))) {
      throw new Error('Invalid ROS 1 catalog node.');
    }
    return {
      moduleKind: 'ros1', catalogId: node.catalogId, name: node.executable, description: node.description,
      notes: [`ROS 1 · ${node.package}`, node.notes].filter(Boolean).join('\n\n'),
      sourceLinks: node.sourceUrl ? [{ label: 'Source', url: node.sourceUrl }] : [],
      ports: node.topics.map((topic, index): RTCPort => ({
        id: `topic-${index + 1}`, name: topic.name, portType: 'data',
        direction: topic.direction === 'input' ? 'in' : 'out', dataType: topic.dataType,
      })),
    };
  });
}

export function catalogSourceLinks(value: unknown): CatalogSourceLink[] {
  if (!Array.isArray(value)) return [];
  const links = new Map<string, CatalogSourceLink>();
  for (const item of value) {
    if (typeof item?.label !== 'string' || typeof item.url !== 'string') continue;
    try {
      const url = new URL(item.url);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) continue;
      if (!links.has(url.href)) links.set(url.href, { label: item.label, url: url.href });
    } catch {
      continue;
    }
  }
  return [...links.values()];
}

export function rtcSourceLinks(entry: { repositoryUrl?: string; directoryUrl?: string; rtcXmlUrl?: string; rawRtcXmlUrl?: string }) {
  return catalogSourceLinks([
    { label: 'Repository', url: entry.repositoryUrl },
    { label: 'Source Directory', url: entry.directoryUrl },
    { label: 'RTC.xml', url: entry.rtcXmlUrl || entry.rawRtcXmlUrl },
  ]);
}

export function ros2SourceLinks(source?: { urls?: string[]; implementationUrl?: string; upstreamSource?: { url?: string } }) {
  return catalogSourceLinks([
    ...(Array.isArray(source?.urls) ? source.urls : []).map(url => ({ label: 'Package Source', url })),
    { label: 'Implementation Source', url: source?.implementationUrl },
    { label: 'Upstream Registration', url: source?.upstreamSource?.url },
  ]);
}

export function readRtcCatalog(value: unknown): CatalogModule[] {
  const entries = (value as { rtcs?: RtcEntry[] } | null)?.rtcs;
  if (!Array.isArray(entries)) throw new Error('RTC カタログの形式が不正です。');
  return entries.map(entry => {
    if (typeof entry?.componentName !== 'string') throw new Error('RTC の名前がありません。');
    const ports: RTCPort[] = [];
    for (const [index, port] of (entry.dataPorts ?? []).entries()) {
      if (port.portType !== 'DataInPort' && port.portType !== 'DataOutPort') continue;
      ports.push({ id: `data-${index}`, name: port.name, portType: 'data',
        direction: port.portType === 'DataInPort' ? 'in' : 'out', dataType: port.dataType });
    }
    for (const [index, port] of (entry.servicePorts ?? []).entries()) {
      ports.push({ id: `service-${index}`, name: port.name, portType: 'service',
        interfaces: (port.interfaces ?? []).filter(item => /^(consumer|provider)$/i.test(item.direction))
          .map(item => ({ name: item.name, interfaceType: item.type,
            polarity: item.direction.toLowerCase() === 'provider' ? 'provider' : 'consumer' })) });
    }
    return { moduleKind: 'rtc', name: entry.componentName, ports,
      sourceLinks: rtcSourceLinks(entry),
      launch: entry.launch?.kind === 'installed' ? entry.launch : undefined, source: entry.source,
      rtcBuilder: { basic: {
        'Module Overview': entry.description ?? '', Category: entry.category ?? '',
        'Vendor *': entry.vendor ?? '', 'Version *': entry.version ?? '', Language: entry.language ?? '',
      } },
      description: entry.description ?? '', repositoryUrl: entry.repositoryUrl,
      rtcXmlUrl: entry.rtcXmlUrl, directoryUrl: entry.directoryUrl, rawRtcXmlUrl: entry.rawRtcXmlUrl };
  });
}

export function rtcCatalogProfileUrl(entry: { rawRtcXmlUrl?: string; rtcXmlUrl?: string }): string | undefined {
  const value = entry.rawRtcXmlUrl || entry.rtcXmlUrl;
  if (!value) return undefined;
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('RTC.xml requires HTTPS.');
  if (url.hostname === 'raw.githubusercontent.com') return url.href;
  const path = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
  if (url.hostname !== 'github.com' || !path) throw new Error('Unsupported RTC.xml URL.');
  return `https://raw.githubusercontent.com/${path[1]}/${path[2]}/${path[3]}`;
}

export function readHakoniwaCatalog(value: unknown): CatalogModule[] {
  const catalog = value as { catalogKind?: string; assets?: AssetEntry[] } | null;
  if (catalog?.catalogKind !== 'hakoniwa-assets' || !Array.isArray(catalog.assets)) {
    throw new Error('箱庭カタログの形式が不正です。');
  }
  return catalog.assets.map(asset => {
    if (typeof asset?.componentName !== 'string' || typeof asset.catalogId !== 'string'
      || !Array.isArray(asset.ports)) throw new Error('箱庭アセットの形式が不正です。');
    const references = Array.isArray(asset.catalogReferences) ? asset.catalogReferences : [];
    const evidence = Array.isArray(asset.evidence?.sources) ? asset.evidence.sources : [];
    const links = [...evidence.map(item => item?.description), ...references.map(item => item?.path)]
      .filter((path): path is string => typeof path === 'string'
        && /^(catalog\/components|tools\/recipe)\/[\w./-]+$/.test(path)
        && path.split('/').every(segment => segment !== '.' && segment !== '..'));
    return { moduleKind: 'hakoniwa', name: asset.componentName, ports: asset.ports,
      description: asset.description, catalogId: asset.catalogId, moduleId: asset.moduleId,
      source: asset.source, sourceLinks: catalogSourceLinks(links.map(path => ({
        label: path.startsWith('tools/') ? 'Implementation Source' : 'Asset Catalog Entry',
        url: `https://github.com/hakoniwalab/hakoniwa-business-pack/blob/main/${path}`,
      }))) };
  });
}

export function readOrinCatalog(value: unknown): CatalogModule[] {
  type ProviderEntry = {
    componentName: string;
    description: string;
    catalogId: string;
    provider: string;
    services?: (OrinOperation & { role: string })[];
    ioVariables: NonNullable<RTCNodeData['orin']>['variables'];
    unavailableVariables?: { object: string; variableName: string }[];
    source?: { path?: string };
  };
  const catalog = value as { catalogKind?: string; providers?: ProviderEntry[] } | null;
  if (catalog?.catalogKind !== 'orin-providers' || !Array.isArray(catalog.providers)) {
    throw new Error('Invalid ORiN provider catalog');
  }
  return catalog.providers.map(entry => {
    if (typeof entry?.componentName !== 'string' || typeof entry.provider !== 'string'
      || typeof entry.catalogId !== 'string' || !Array.isArray(entry.ioVariables)) {
      throw new Error('Invalid ORiN provider entry');
    }
    const profilePath = entry.source?.path;
    const sourceLinks = typeof profilePath === 'string'
      && /^profiles\/iso22166-202\/orin\/[\w/-]+\/(?:iso22166_202|ISO)\.xml$/.test(profilePath)
      ? [{ label: profilePath.slice(profilePath.lastIndexOf('/') + 1), url: `https://github.com/Nobu19800/RTC-Agent-Tools/blob/main/${profilePath}` }]
      : [];
    const unavailable = (entry.unavailableVariables ?? []).map(variable => ({
      ...variable, id: `${variable.object}.${variable.variableName}`,
    }));
    const ports = new Map<string, RTCServicePort>();
    for (const service of entry.services ?? []) {
      if (service.role !== 'provider' || typeof service.method !== 'string' || !service.method.trim()) continue;
      const portName = `${service.object}.${service.method}`;
      let port = ports.get(portName);
      if (!port) {
        port = { id: `orin-${service.method.toLowerCase()}-${service.object}`, name: portName,
          portType: 'service', interfaces: [] };
        ports.set(portName, port);
      }
      port.interfaces.push({
        name: service.command,
        interfaceType: `ORiN2::${service.caoClass}::${service.command}`,
        polarity: 'provider',
        orinOperation: service,
      });
    }
    return {
      moduleKind: 'orin', name: entry.componentName, catalogId: entry.catalogId, ports: [...ports.values()],
      description: entry.description, sourceLinks,
      orin: { provider: entry.provider, variables: [...entry.ioVariables, ...unavailable] },
    };
  });
}
