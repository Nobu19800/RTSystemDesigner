import { useLanguage } from './i18n';
import { useId, useState } from 'react';
import { categories, callbacks, callbackGeneration } from './rtcProfileOptions';
import type { IdlDefinition } from './rtcIdl';
import type { RTCContainerSettings } from './RTCContainerSettings';

type Settings = Record<string, string>;

export function DataTypePicker({ value, options, update }: {
  value: string; options: string[]; update: (value: string) => void;
}) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const words = search.toLowerCase().trim().split(/\s+/);
  const matches = options.filter(type => words.every(word => type.toLowerCase().includes(word)));
  return <>
    <label className="rtc-profile-field">{t("Search Data Types")}
      <input type="search" value={search} onChange={e => setSearch(e.target.value)} />
    </label>
    <Choice label="Data Type" value={value} options={matches} update={update} />
  </>;
}

export function Fields({ values, update, fields, multiline = [], required = [] }: {
  values?: Settings;
  update: (field: string, value: string) => void;
  fields: string[];
  multiline?: string[];
  required?: string[];
}) {
  const { t } = useLanguage();
  return fields.map(field => (
    <label className="rtc-profile-field" key={field}>
      {t(field)}
      {multiline.includes(field)
        ? <textarea value={values?.[field] ?? ''} onChange={e => update(field, e.target.value)} />
        : <input required={required.includes(field)} value={values?.[field] ?? ''} onChange={e => update(field, e.target.value)} />}
    </label>
  ));
}

export function Choice({ label, value, options, update, editable = false, required = false }: {
  label: string;
  value?: string;
  options: readonly string[];
  update: (value: string) => void;
  editable?: boolean;
  required?: boolean;
}) {
  const { t } = useLanguage();
  const id = useId();
  return (
    <label className="rtc-profile-field">
      {t(label)}
      {editable ? <>
        <input value={value ?? ''} list={id} required={required} onChange={e => update(e.target.value)} />
        <datalist id={id}>{options.map(option => <option key={option} value={option} />)}</datalist>
      </> : <select value={value ?? ''} onChange={e => update(e.target.value)}>
        <option value="">{t("未設定")}</option>
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map(option => <option key={option}>{option}</option>)}
      </select>}
    </label>
  );
}

export function RadioOptions({ label, value, options, update, disabled = false }: {
  label: string; value?: string; options: string[]; update: (value: string) => void; disabled?: boolean;
}) {
  const { t } = useLanguage();
  const id = useId();
  return <fieldset className="rtc-profile-radio" disabled={disabled}>
    <legend>{t(label)}</legend>
    {options.map(option => <label key={option}>
      <input type="radio" name={id} checked={value === option} onChange={() => update(option)} />
      {option}
    </label>)}
  </fieldset>;
}

export function Toggle({ label, checked, update }: {
  label: string; checked: boolean; update: (value: boolean) => void;
}) {
  const { t } = useLanguage();
  return <label className="rtc-profile-toggle"><input type="checkbox" checked={checked} onChange={e => update(e.target.checked)} />{t(label)}</label>;
}

export type RTCBuilderProfile = {
  container?: RTCContainerSettings;
  idlDefinitions?: IdlDefinition[];
  basic?: Settings;
  activities?: Record<string, Settings>;
  document?: Settings;
  fsm?: { enabled?: boolean; kind?: string; scxml?: string; portName?: string; variableName?: string };
};

export function ProfileSettings({ section, profile, language, update }: {
  section: 'general' | 'activity' | 'fsm' | 'documentation';
  profile: RTCBuilderProfile;
  language?: string;
  update: (patch: Partial<RTCBuilderProfile>) => void;
}) {
  const { t } = useLanguage();
  const [callback, setCallback] = useState(callbacks[0]);
  const [eventIndex, setEventIndex] = useState(0);
  const [fsmError, setFsmError] = useState('');
  const basic = profile.basic ?? {};
  const setBasic = (field: string, value: string) => update({ basic: { ...basic, [field]: value } });
  const activity = profile.activities?.[callback];
  const setActivity = (field: string, value: string) => update({
    activities: { ...profile.activities, [callback]: { ...activity, [field]: value } },
  });
  const fsm = profile.fsm ?? {};
  const setFsm = (patch: Partial<NonNullable<RTCBuilderProfile['fsm']>>) => update({ fsm: { ...fsm, ...patch } });
  const scxml = fsm.scxml ? new DOMParser().parseFromString(fsm.scxml, 'application/xml') : undefined;
  const transitions = Array.from(scxml?.getElementsByTagNameNS('*', 'transition') ?? [])
    .filter(transition => transition.hasAttribute('event'));
  const documentation = ['Overview', 'Input / Output', 'Algorithm', 'References', 'Author / Contact', 'License / Terms'];
  return <>
    {section === 'general' && <section className="port-property">
      <h3>{t("Basic Profile")}</h3>
      <Fields values={basic} update={setBasic}
        fields={['Module Overview', 'Version *', 'Vendor *', 'Maximum Instances', 'Execution Rate (Hz)', 'Overview', 'RTC Type']}
        multiline={['Overview']} required={['Version *', 'Vendor *']} />
      <Choice label="Category *" value={basic.Category} options={categories} update={value => setBasic('Category', value)} editable required />
      <Choice label="Component Type" value={basic['Component Type']} options={['STATIC', 'UNIQUE', 'COMMUTATIVE']} update={value => setBasic('Component Type', value)} />
      <Choice label="Activity Type" value={basic['Activity Type']} options={['PERIODIC', 'SPORADIC', 'EVENTDRIVEN']} update={value => setBasic('Activity Type', value)} />
      <Choice label="Execution Context" value={basic['Execution Context']} options={['PeriodicExecutionContext', 'ExtTrigExecutionContext']} update={value => setBasic('Execution Context', value)} />
      <RadioOptions label="Generation Language" value={basic.Language?.trim() || language?.trim() || 'C++'} options={['C++', 'Java', 'Python', 'Lua', 'Processing', 'JavaScript', 'Go', 'Rust', 'Ruby', 'C#']} update={value => setBasic('Language', value)} />
      <Toggle label="Choreonoid" checked={basic.Choreonoid === 'true'} update={value => setBasic('Choreonoid', String(value))} />
    </section>}
    {section === 'activity' && <section className="port-property">
      <h3>{t("Activity")}</h3>
      <label className="rtc-profile-field">{t("Callback")}
        <select size={6} value={callback} onChange={e => setCallback(e.target.value)}>
          {callbacks.map(name => <option key={name} value={name}>
            {name} — {callbackGeneration(name, profile.activities?.[name]?.Generate)}
          </option>)}
        </select>
      </label>
      <label className="rtc-profile-field">{t("Activity Name")}<input readOnly value={callback} /></label>
      <RadioOptions label="Generate" value={callbackGeneration(callback, activity?.Generate)} options={['ON', 'OFF']} update={value => setActivity('Generate', value)} />
      <Fields values={activity} update={setActivity} fields={['Overview', 'Precondition', 'Postcondition']} multiline={['Overview', 'Precondition', 'Postcondition']} />
    </section>}
    {section === 'fsm' && <section className="port-property">
      <h3>FSM</h3>
      <Toggle label="Use FSM" checked={!!fsm.enabled} update={enabled => setFsm({ enabled })} />
      {fsm.enabled && <>
        <RadioOptions label="FSM Type" value={fsm.kind ?? 'StaticFSM'} options={['StaticFSM', 'DynamicFSM']} update={kind => setFsm({ kind })} />
        <Fields values={{ 'Event Port Name': fsm.portName ?? '', 'Event Variable Name': fsm.variableName ?? '' }}
          fields={['Event Port Name', 'Event Variable Name']}
          update={(field, value) => setFsm(field === 'Event Port Name' ? { portName: value } : { variableName: value })} />
        {!fsm.scxml && <button type="button" onClick={() => setFsm({ scxml: '<scxml xmlns="http://www.w3.org/2005/07/scxml" version="1.0"/>\n' })}>{t("New SCXML")}</button>}
        <label className="rtc-profile-field">{t("Import SCXML")}
          <input type="file" accept=".scxml,.xml" onChange={async e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (!file) return;
            try {
              const source = await file.text();
              const document = new DOMParser().parseFromString(source, 'application/xml');
              if (document.documentElement.localName !== 'scxml' || document.querySelector('parsererror')) {
                throw new Error(t("Invalid SCXML"));
              }
              setFsm({ scxml: source });
              setFsmError('');
            } catch (error) {
              setFsmError(String(error));
            }
          }} />
        </label>
        <label className="rtc-profile-field">SCXML
          <textarea rows={8} value={fsm.scxml ?? ''} onChange={e => { setFsmError(''); setFsm({ scxml: e.target.value }); }} />
        </label>
        {(fsmError || (fsm.scxml && scxml?.documentElement.localName !== 'scxml')) &&
          <p role="alert">{fsmError || 'Invalid SCXML'}</p>}
        {transitions.length > 0 && <>
          <label className="rtc-profile-field">{t("Events")}
            <select value={Math.min(eventIndex, transitions.length - 1)} onChange={e => setEventIndex(Number(e.target.value))}>
              {transitions.map((item, index) => <option key={index} value={index}>
                {item.getAttribute('event')} ({item.parentElement?.getAttribute('id')} → {item.getAttribute('target')})
              </option>)}
            </select>
          </label>
          {['Event', 'Source', 'Target', 'Data Type', 'Overview', 'Type Description', 'Element Count', 'Meaning', 'Unit', 'Processing'].map((name, index) => {
            const item = transitions[Math.min(eventIndex, transitions.length - 1)];
            const key = ['event', 'source', 'target', 'dataType', 'description', 'typeDescription', 'elementCount', 'meaning', 'unit', 'processing'][index];
            return <label className="rtc-profile-field" key={key}>{name}<input readOnly
              value={(key === 'source' ? item.parentElement?.getAttribute('id') : item.getAttribute(key)) ?? ''} /></label>;
          })}
        </>}
      </>}
    </section>}
    {section === 'documentation' && <section className="port-property">
      <h3>{t("Documentation")}</h3>
      <Fields values={profile.document} fields={documentation} multiline={documentation}
        update={(field, value) => update({ document: { ...profile.document, [field]: value } })} />
    </section>}
  </>;
}
