import { Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { Alert, Button } from './ui.jsx';

export default function BackupCodes({ codes, onDone }) {
  const [saved, setSaved] = useState(false);
  const [copyState, setCopyState] = useState('idle');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 2500);
    } catch {
      setCopyState('failed');
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([`Secure Login backup codes\nEach code works once.\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
    Object.assign(document.createElement('a'), { href: url, download: 'secure-login-backup-codes.txt' }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <Alert kind="warning">
        Save these codes now. They are shown only this once. Each one logs you in a single time if you lose your phone.
      </Alert>
      <ol className="grid gap-x-6 gap-y-2 rounded-lg border border-line bg-ink p-4 font-mono sm:grid-cols-2" aria-label="Backup codes">
        {codes.map((code) => <li key={code} className="tracking-wide">{code}</li>)}
      </ol>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={copy}>
          {copyState === 'copied' ? <Check className="size-4 text-good" /> : <Copy className="size-4" />}
          <span aria-live="polite">{copyState === 'copied' ? 'Copied' : 'Copy codes'}</span>
        </Button>
        <Button variant="secondary" onClick={download}><Download className="size-4" />Download as text</Button>
      </div>
      {copyState === 'failed' && <Alert>The browser blocked copying. Select the codes and copy them by hand.</Alert>}
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-5 accent-brand" />
        I have saved these codes somewhere safe
      </label>
      <Button disabled={!saved} onClick={onDone}>Finish</Button>
    </div>
  );
}
