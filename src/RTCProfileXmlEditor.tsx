import { useState } from 'react';
import { parseRtcProfile, serializeRtcProfile } from './rtcProfileXml';
import type { RTCNodeData } from './rtcTypes';

export default function RTCProfileXmlEditor({ data, idlFile, update }: {
  data: RTCNodeData;
  idlFile: (type: string) => string;
  update: (data: RTCNodeData) => void;
}) {
  const [draft, setDraft] = useState<string>();
  const [status, setStatus] = useState('');
  const source = draft ?? serializeRtcProfile(data, idlFile);
  return <div className="property-content">
    <label className="rtc-profile-field">RTC.xml
      <textarea className="rtc-xml-editor" rows={20} spellCheck={false} value={source} onChange={e => setDraft(e.target.value)} />
    </label>
    <div className="port-add-buttons">
      <button type="button" disabled={draft === undefined} onClick={() => {
        try {
          update(parseRtcProfile(source, data));
          setDraft(undefined);
          setStatus('RTC profile updated.');
        } catch (error) {
          setStatus(String(error));
        }
      }}>Update</button>
      <label>Open XML
        <input type="file" accept=".xml" onChange={async e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (!file) return;
          try {
            setDraft(await file.text());
            setStatus('');
          } catch (error) {
            setStatus(String(error));
          }
        }} />
      </label>
      <button type="button" onClick={() => {
        const url = URL.createObjectURL(new Blob([source], { type: 'application/xml' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'RTC.xml';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Download RTC.xml</button>
    </div>
    {status && <p role="status">{status}</p>}
  </div>;
}
