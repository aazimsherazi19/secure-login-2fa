import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import BackupCodes from '../components/BackupCodes.jsx';
import CodeInput from '../components/CodeInput.jsx';
import { PageHeader } from '../components/layouts.jsx';
import { Alert, Button, Card, Field } from '../components/ui.jsx';
import { useForm } from '../components/useForm.js';
import { useAuth } from '../context/AuthContext.jsx';
import { enableTwoFactor, startTwoFactorSetup } from '../services/account.js';

const STEPS = ['Confirm password', 'Scan QR code', 'Save backup codes'];

function Progress({ current }) {
  return (
    <ol className="mb-6 grid grid-cols-3 gap-3" aria-label="Setup progress">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === current ? 'step' : undefined}
          className={`border-t-2 pt-2.5 text-sm font-semibold ${i <= current ? 'border-cyan' : 'border-line text-muted'}`}>
          {label}
        </li>
      ))}
    </ol>
  );
}

export default function TwoFactorSetup() {
  const { twoFactor, refresh } = useAuth();
  const navigate = useNavigate();
  const [setup, setSetup] = useState(null);
  const [codes, setCodes] = useState(null);
  const passwordForm = useForm({ password: '' }, async ({ password }) => setSetup(await startTwoFactorSetup(password)));
  const codeForm = useForm({ code: '' }, async ({ code }) => {
    try {
      setCodes((await enableTwoFactor(code)).backupCodes);
    } catch (error) {
      codeForm.set('code', '');
      throw error;
    }
  });

  if (twoFactor.enabled && !codes) return <Navigate to="/settings" replace />;
  const finish = async () => {
    await refresh();
    navigate('/dashboard', { replace: true, state: { notice: 'Two-factor authentication is on. You will need a code at your next login.' } });
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Turn on two-factor authentication" />
      <Progress current={codes ? 2 : setup ? 1 : 0} />
      <Card>
        {codes ? <BackupCodes codes={codes} onDone={finish} /> : setup ? (
          <div className="grid gap-7 sm:grid-cols-[auto_1fr]">
            <img src={setup.qrCode} alt="QR code for your authenticator app" width="200" height="200" className="mx-auto rounded-lg bg-white" />
            <div className="min-w-0 space-y-5">
              <p className="text-sm leading-relaxed text-muted">
                In Google Authenticator or Microsoft Authenticator, add an account and scan this code. Then enter the six digits it shows. The code expires in 10 minutes.
              </p>
              <details className="text-sm">
                <summary className="font-semibold text-link">Can't scan it?</summary>
                <p className="mt-2 text-muted">Choose manual entry in the app, pick "time based", and type this key:</p>
                <p className="mt-2 rounded-lg border border-line bg-ink p-3 font-mono break-words">{setup.manualKey}</p>
              </details>
              <form onSubmit={codeForm.onSubmit} noValidate className="space-y-5">
                <Alert>{codeForm.error}</Alert>
                <CodeInput autoFocus value={codeForm.values.code} onChange={(v) => codeForm.set('code', v)} error={codeForm.fields.code} />
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" busy={codeForm.busy}>Confirm and turn on</Button>
                  <Button variant="secondary" onClick={() => { setSetup(null); passwordForm.reset(); codeForm.reset(); }}>Start again</Button>
                </div>
              </form>
            </div>
          </div>
        ) : (
          <form onSubmit={passwordForm.onSubmit} noValidate className="max-w-md space-y-5">
            <p className="text-sm leading-relaxed text-muted">You need an authenticator app on your phone. First, confirm your password.</p>
            <Alert>{passwordForm.error}</Alert>
            <Field label="Password" type="password" autoComplete="current-password" autoFocus {...passwordForm.bind('password')} />
            <Button type="submit" busy={passwordForm.busy}>Continue</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
