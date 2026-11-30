import { useLanguage } from './i18n';
import { useState } from 'react';
import { Choice, Toggle } from './RTCProfileSettings';

type Version = { id: string; os: string };
type Middleware = {
  name: string;
  type: string;
  versions: Version[];
  supported_os?: string[];
  has_language_selection?: boolean;
  functional_presets?: Record<string, string[]>;
  default_libs?: string[];
};
type Target = {
  id: string;
  middleware: string;
  version: string;
  os: string;
  workspace: string;
  language: string;
  configuration: string;
  presets: string[];
  libraries: string[];
  repositories: { url: string; branch: string }[];
};
export type RTCContainerSettings = { middlewares?: Middleware[]; targets?: Target[] };

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function readMiddlewares(source: string): Middleware[] {
  const { middlewares } = JSON.parse(source);
  if (!Array.isArray(middlewares) || !middlewares.length || middlewares.some(item =>
    !item || typeof item.name !== 'string' || typeof item.type !== 'string' ||
    !Array.isArray(item.versions) || !item.versions.length ||
    item.versions.some((version: Version) => !version || typeof version.id !== 'string' || typeof version.os !== 'string') ||
    (item.supported_os != null && !stringList(item.supported_os)) ||
    (item.default_libs != null && !stringList(item.default_libs)) ||
    (item.functional_presets != null && (typeof item.functional_presets !== 'object' ||
      Array.isArray(item.functional_presets) || !Object.values(item.functional_presets).every(stringList))))) {
    throw new Error('Invalid RTC Builder container settings.');
  }
  return middlewares;
}

function defaults(middleware: Middleware): Omit<Target, 'id' | 'workspace'> {
  return {
    middleware: middleware.name, version: middleware.versions[0].id,
    os: middleware.type === 'free' ? middleware.supported_os?.[0] ?? '' : middleware.versions[0].os,
    language: 'C++', configuration: middleware.type === 'link' ? 'Min' : 'Std',
    presets: [], libraries: middleware.default_libs ?? [], repositories: [],
  };
}

export default function RTCContainerSettingsEditor({ name, overview, settings, update }: {
  name: string;
  overview: string;
  settings: RTCContainerSettings;
  update: (settings: RTCContainerSettings) => void;
}) {
  const { t } = useLanguage();
  const [selected, select] = useState('');
  const [error, setError] = useState('');
  const [repository, setRepository] = useState({ url: '', branch: '' });
  const middlewares = settings.middlewares ?? [];
  const targets = settings.targets ?? [];
  const target = targets.find(item => item.id === selected) ?? targets[0];
  const middleware = middlewares.find(item => item.name === target?.middleware);
  const change = (patch: Partial<Target>) => update({
    ...settings, targets: targets.map(item => item.id === target?.id ? { ...item, ...patch } : item),
  });
  return <div className="property-content">
    <label className="rtc-profile-field">{t("Container Settings JSON")}
      <input type="file" accept=".json" onChange={async e => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (!file) return;
        try {
          update({ ...settings, middlewares: readMiddlewares(await file.text()) });
          setError('');
        } catch (cause) {
          setError(String(cause));
        }
      }} />
    </label>
    {error && <p role="alert">{error}</p>}
    <label className="rtc-profile-field">{t("Module Name")}<input readOnly value={name} /></label>
    <label className="rtc-profile-field">{t("Overview")}<input readOnly value={overview} /></label>
    <h3>{t("Target List")}</h3>
    <table className="rtc-settings-table">
      <thead><tr><th scope="col">{t("Middleware")}</th><th scope="col">{t("Version")}</th><th scope="col">{t("OS Version")}</th></tr></thead>
      <tbody>{targets.map(item => <tr key={item.id}>
        <td><button type="button" aria-pressed={item.id === target?.id} onClick={() => select(item.id)}>{item.middleware}</button></td>
        <td>{item.version}</td><td>{item.os}</td>
      </tr>)}</tbody>
    </table>
    <div className="port-add-buttons">
      <button type="button" disabled={!middlewares.length} onClick={() => {
        const id = crypto.randomUUID();
        update({ ...settings, targets: [...targets, { id, workspace: '', ...defaults(middlewares[0]) }] });
        select(id);
      }}>{t("Add Target")}</button>
      <button type="button" disabled={!target} onClick={() => update({ ...settings, targets: targets.filter(item => item.id !== target?.id) })}>{t("Delete Target")}</button>
    </div>
    {target && <>
      <Choice label="Middleware" value={target.middleware} options={middlewares.map(item => item.name)} update={name => {
        const option = middlewares.find(item => item.name === name);
        if (option) change(defaults(option));
      }} />
      <Choice label="Version" value={target.version} options={middleware?.versions.map(item => item.id) ?? []} update={version => {
        const option = middleware?.versions.find(item => item.id === version);
        if (option) change({ version, os: middleware?.type === 'free' ? target.os : option.os });
      }} />
      {middleware?.type === 'free'
        ? <Choice label="OS Version" value={target.os} options={middleware.supported_os ?? []} update={os => change({ os })} />
        : <label className="rtc-profile-field">{t("OS Version")}<input disabled value={target.os} /></label>}
      <label className="rtc-profile-field">{t("Workspace")}<input value={target.workspace} onChange={e => change({ workspace: e.target.value })} /></label>
      {middleware?.has_language_selection
        ? <Choice label="Language" value={target.language} options={['C++', 'Python']} update={language => change({ language })} />
        : <label className="rtc-profile-field">{t("Language")}<input disabled value={target.language} /></label>}
      {middleware?.type === 'link'
        ? <Choice label="Configuration" value={target.configuration} options={['Min', 'Full']} update={configuration => change({ configuration })} />
        : <label className="rtc-profile-field">{t("Configuration")}<input disabled value={target.configuration} /></label>}
      <h3>{t("Functional Modules")}</h3>
      {Object.entries(middleware?.functional_presets ?? {}).map(([name, libraries]) =>
        <Toggle key={name} label={name} checked={target.presets.includes(name)} update={enabled => {
          const presets = enabled ? [...target.presets, name] : target.presets.filter(item => item !== name);
          const retained = new Set([...middleware?.default_libs ?? [], ...presets.flatMap(item => middleware?.functional_presets?.[item] ?? [])]);
          change({ presets, libraries: enabled
            ? [...new Set([...target.libraries, ...libraries])]
            : target.libraries.filter(item => !libraries.includes(item) || retained.has(item)) });
        }} />)}
      <h3>{t("Libraries")}</h3>
      <table className="rtc-settings-table"><tbody>{target.libraries.map((name, index) => <tr key={index}>
        <td><input aria-label={`Library ${index + 1}`} value={name} onChange={e => change({ libraries: target.libraries.map((item, i) => i === index ? e.target.value : item) })} /></td>
        <td><button type="button" onClick={() => change({ libraries: target.libraries.filter((_, i) => i !== index) })}>{t("Delete")}</button></td>
      </tr>)}</tbody></table>
      <button type="button" onClick={() => change({ libraries: [...target.libraries, ''] })}>{t("Add Library")}</button>
      <h3>{t("Repositories")}</h3>
      <label className="rtc-profile-field">URL<input value={repository.url} onChange={e => setRepository({ ...repository, url: e.target.value })} /></label>
      <label className="rtc-profile-field">{t("Branch")}<input value={repository.branch} onChange={e => setRepository({ ...repository, branch: e.target.value })} /></label>
      <button type="button" disabled={!repository.url.trim() || !repository.branch.trim()} onClick={() => {
        change({ repositories: [...target.repositories, { url: repository.url.trim(), branch: repository.branch.trim() }] });
        setRepository({ url: '', branch: '' });
      }}>{t("Add Repository")}</button>
      <table className="rtc-settings-table">
        <thead><tr><th scope="col">URL</th><th scope="col">{t("Branch")}</th><th scope="col">{t("Actions")}</th></tr></thead>
        <tbody>{target.repositories.map((item, index) => <tr key={index}>
          <td>{item.url}</td><td>{item.branch}</td>
          <td><button type="button" onClick={() => change({ repositories: target.repositories.filter((_, i) => i !== index) })}>{t("Delete")}</button></td>
        </tr>)}</tbody>
      </table>
    </>}
  </div>;
}
