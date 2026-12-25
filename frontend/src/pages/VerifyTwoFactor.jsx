import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import CodeInput from '../components/CodeInput.jsx';
import { AuthPage } from '../components/layouts.jsx';
import { Alert, Button, Field, Loading, TextButton } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import * as authApi from '../services/auth.js';

export default function VerifyTwoFactor() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [method, setMethod] = useState('totp');
  const [code, setCode] = useState('');
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const [expiresAt, setExpiresAt] = useState(null);
  const [now, setNow] = useState(Date.now());

  const restart = (notice) => navigate('/login', { replace: true, state: { notice, noticeKind: 'warning', from: state?.from } });

  useEffect(() => {
    let active = true;
    authApi.getChallenge()
      .then((challenge) => active && setExpiresAt(Date.now() + challenge.secondsLeft * 1000))
      .catch((error) => active && restart(error.message));
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const secondsLeft = expiresAt ? Math.max(0, Math.round((expiresAt - now) / 1000)) : null;
  useEffect(() => {
    if (secondsLeft === 0) restart('The verification step timed out. Log in again.');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  const submit = async (value = code) => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await authApi.verifyTwoFactor(method, value);
      await refresh();
    } catch (error) {
      if (error.code === 'CHALLENGE_INVALID') return restart(error.message);
      setFailure(error);
      setCode('');
    } finally {
      setBusy(false);
    }
  };
  const switchMethod = () => {
    setMethod(method === 'totp' ? 'backup_code' : 'totp');
    setCode('');
    setFailure(null);
  };
  const cancel = async () => {
    await authApi.logout().catch(() => {});
    navigate('/login', { replace: true });
  };

  if (secondsLeft === null) return <Loading />;
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
  return (
    <AuthPage
      title="Confirm it's you"
      intro={method === 'totp' ? 'Enter the code for Secure Login from your authenticator app.' : 'Enter one of the backup codes you saved. It will stop working after this.'}
      footer={<TextButton onClick={cancel}>Cancel and log in as someone else</TextButton>}
    >
      <form noValidate className="space-y-5" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <Alert>{failure?.message}</Alert>
        {method === 'totp' ? (
          <CodeInput key="totp" autoFocus value={code} onChange={setCode} onComplete={submit} error={failure?.fields?.code} />
        ) : (
          <Field
            key="backup" label="Backup code" autoFocus autoComplete="off" spellCheck={false} placeholder="ABCD-EFGH-JKMN"
            value={code} onChange={(e) => setCode(e.target.value)} error={failure?.fields?.code}
          />
        )}
        <Button type="submit" busy={busy} disabled={!code} className="w-full">Verify</Button>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <TextButton onClick={switchMethod}>{method === 'totp' ? 'Use a backup code' : 'Use your authenticator app'}</TextButton>
          <span className="text-muted">Time left <span className="font-mono">{clock}</span></span>
        </div>
      </form>
    </AuthPage>
  );
}
