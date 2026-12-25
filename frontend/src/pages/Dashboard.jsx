import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import ActivityList, { formatDate } from '../components/ActivityList.jsx';
import { PageHeader } from '../components/layouts.jsx';
import TwoFactorDialogs from '../components/TwoFactorDialogs.jsx';
import { Alert, Badge, Button, ButtonLink, Card, Loading, TextLink } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getDashboard } from '../services/account.js';

const Row = ({ label, children }) => (
  <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5">
    <dt className="text-muted">{label}</dt>
    <dd className="min-w-0 font-semibold break-words">{children}</dd>
  </div>
);

function advice(data) {
  const failing = data.security.checks.filter((c) => !c.ok).map((c) => c.id);
  return [
    failing.includes('two_factor') && 'Two-factor authentication is off, so your password is the only protection.',
    failing.includes('backup_codes') && `Only ${data.twoFactor.backupCodesLeft} backup codes are left. Replace them before they run out.`,
    failing.includes('failed_logins') && `${data.security.failedLoginsLast7Days} logins failed in the last 7 days. If that was not you, change your password.`,
  ].filter(Boolean);
}

export default function Dashboard() {
  const { refresh } = useAuth();
  const { state } = useLocation();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(state?.notice ?? '');
  const [dialog, setDialog] = useState(null);

  const load = useCallback(() => {
    setError('');
    return getDashboard().then(setData).catch((failure) => setError(failure.message));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) return <div className="space-y-4"><Alert>{error}</Alert><Button onClick={load}>Try again</Button></div>;
  if (!data) return <Loading />;
  const { user, twoFactor, security } = data;
  const strong = security.status === 'strong';
  const StatusIcon = strong ? ShieldCheck : ShieldAlert;
  const items = advice(data);

  return (
    <>
      <PageHeader title={`Welcome, ${user.fullName.split(' ')[0]}`} />
      {notice && <div className="mb-6"><Alert kind="success">{notice}</Alert></div>}

      <section className={`mb-6 flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:p-6 ${strong ? 'border-good/40 bg-good/8' : 'border-warn/40 bg-warn/8'}`}>
        <StatusIcon className={`size-10 shrink-0 ${strong ? 'text-good' : 'text-warn'}`} aria-hidden />
        <div className="flex-1">
          <h2 className="text-lg font-bold">{strong ? 'Your account is well protected' : 'Your account needs attention'}</h2>
          {strong
            ? <p className="mt-1 text-sm text-muted">Two-factor authentication is on. Failed logins in the last 7 days: {security.failedLoginsLast7Days}.</p>
            : <ul className="mt-1 space-y-1 text-sm text-muted">{items.map((text) => <li key={text}>{text}</li>)}</ul>}
        </div>
        {!twoFactor.enabled && <ButtonLink to="/two-factor/setup">Turn on 2FA</ButtonLink>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile" action={<TextLink to="/settings" className="text-sm">Edit</TextLink>}>
          <dl className="divide-y divide-line text-sm">
            <Row label="Name">{user.fullName}</Row>
            <Row label="Email">{user.email}</Row>
            <Row label="Member since">{formatDate(user.createdAt)}</Row>
            <Row label="Password changed">{formatDate(user.passwordChangedAt)}</Row>
            <Row label="Open sessions">{security.activeSessions}</Row>
          </dl>
        </Card>
        <Card title="Two-factor authentication" action={<Badge kind={twoFactor.enabled ? 'good' : 'warn'}>{twoFactor.enabled ? 'On' : 'Off'}</Badge>}>
          {twoFactor.enabled ? (
            <>
              <dl className="divide-y divide-line text-sm">
                <Row label="Turned on">{formatDate(twoFactor.enabledAt)}</Row>
                <Row label="Backup codes left">{twoFactor.backupCodesLeft} of 10</Row>
              </dl>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => setDialog('regenerate')}>Replace backup codes</Button>
                <Button variant="danger" onClick={() => setDialog('disable')}>Turn off</Button>
              </div>
            </>
          ) : (
            <p className="text-sm leading-relaxed text-muted">
              Turn it on to require a code from Google Authenticator or Microsoft Authenticator at every login.
            </p>
          )}
        </Card>
        <Card title="Recent login activity" className="lg:col-span-2" action={<TextLink to="/history" className="text-sm">See all</TextLink>}>
          <ActivityList items={data.recentActivity} />
        </Card>
      </div>
      <TwoFactorDialogs open={dialog} onClose={() => setDialog(null)} onChanged={(message) => { setNotice(message); load(); refresh(); }} />
    </>
  );
}
