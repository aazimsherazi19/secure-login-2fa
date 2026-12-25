import { useState } from 'react';
import { disableTwoFactor, regenerateBackupCodes } from '../services/account.js';
import BackupCodes from './BackupCodes.jsx';
import CodeInput from './CodeInput.jsx';
import { Alert, Button, Dialog, Field, TextButton } from './ui.jsx';
import { useForm } from './useForm.js';

function DisableForm({ onCancel, onDone }) {
  const [method, setMethod] = useState('totp');
  const form = useForm({ password: '', code: '' }, async (values) => {
    await disableTwoFactor({ ...values, method });
    onDone('Two-factor authentication is off. Your backup codes no longer work.');
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-5">
      <p className="text-sm leading-relaxed text-muted">Your account will be protected by its password alone, and your backup codes will stop working.</p>
      <Alert>{form.error}</Alert>
      <Field label="Password" type="password" autoComplete="current-password" {...form.bind('password')} />
      {method === 'totp'
        ? <CodeInput label="Authenticator code" value={form.values.code} onChange={(v) => form.set('code', v)} error={form.fields.code} />
        : <Field label="Backup code" autoComplete="off" placeholder="ABCD-EFGH-JKMN" {...form.bind('code')} />}
      <TextButton className="text-sm" onClick={() => { setMethod(method === 'totp' ? 'backup_code' : 'totp'); form.set('code', ''); }}>
        {method === 'totp' ? 'Use a backup code' : 'Use your authenticator app'}
      </TextButton>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="danger" busy={form.busy}>Turn off 2FA</Button>
        <Button variant="secondary" onClick={onCancel}>Keep it on</Button>
      </div>
    </form>
  );
}

function RegenerateForm({ onCancel, onDone }) {
  const [codes, setCodes] = useState(null);
  const form = useForm({ password: '', code: '' }, async (values) => setCodes((await regenerateBackupCodes(values)).backupCodes));
  if (codes) return <BackupCodes codes={codes} onDone={() => onDone('New backup codes are ready. The old ones no longer work.')} />;
  return (
    <form onSubmit={form.onSubmit} noValidate className="space-y-5">
      <p className="text-sm leading-relaxed text-muted">You will get ten new codes. All your current codes will stop working.</p>
      <Alert>{form.error}</Alert>
      <Field label="Password" type="password" autoComplete="current-password" {...form.bind('password')} />
      <CodeInput label="Authenticator code" value={form.values.code} onChange={(v) => form.set('code', v)} error={form.fields.code} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" busy={form.busy}>Create new codes</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

/** `open` is "disable", "regenerate" or null. */
export default function TwoFactorDialogs({ open, onClose, onChanged }) {
  const done = (message) => { onClose(); onChanged(message); };
  return (
    <>
      <Dialog open={open === 'disable'} title="Turn off two-factor authentication?" onClose={onClose}>
        <DisableForm onCancel={onClose} onDone={done} />
      </Dialog>
      <Dialog open={open === 'regenerate'} title="Replace backup codes" onClose={onClose}>
        <RegenerateForm onCancel={onClose} onDone={done} />
      </Dialog>
    </>
  );
}
