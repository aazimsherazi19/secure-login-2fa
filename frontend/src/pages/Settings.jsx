import { useState } from 'react';
import { PageHeader } from '../components/layouts.jsx';
import PasswordRules from '../components/PasswordRules.jsx';
import TwoFactorDialogs from '../components/TwoFactorDialogs.jsx';
import { Alert, Badge, Button, ButtonLink, Card, Field } from '../components/ui.jsx';
import { useForm } from '../components/useForm.js';
import { useAuth } from '../context/AuthContext.jsx';
import { changePassword, updateProfile } from '../services/account.js';

function ProfileForm() {
  const { user, refresh } = useAuth();
  const [saved, setSaved] = useState(false);
  const form = useForm({ fullName: user.fullName }, async ({ fullName }) => {
    setSaved(false);
    await updateProfile(fullName);
    await refresh();
    setSaved(true);
  });
  return (
    <Card title="Profile">
      <form onSubmit={form.onSubmit} noValidate className="max-w-md space-y-5">
        <Alert>{form.error}</Alert>
        {saved && !form.busy && !form.error && <Alert kind="success">Profile saved.</Alert>}
        <Field label="Full name" autoComplete="name" {...form.bind('fullName')} />
        <Field label="Email address" value={user.email} readOnly hint="Your email is your login name and cannot be changed." />
        <Button type="submit" busy={form.busy}>Save profile</Button>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const { refresh } = useAuth();
  const [done, setDone] = useState('');
  const form = useForm({ currentPassword: '', newPassword: '', confirmPassword: '' }, async (values) => {
    setDone('');
    const { message } = await changePassword(values);
    form.reset();
    setDone(message);
    refresh();
  });
  return (
    <Card title="Change password">
      <form onSubmit={form.onSubmit} noValidate className="max-w-md space-y-5">
        <Alert>{form.error}</Alert>
        <Alert kind="success">{!form.error && done}</Alert>
        <Field label="Current password" type="password" autoComplete="current-password" {...form.bind('currentPassword')} />
        <Field label="New password" type="password" autoComplete="new-password" {...form.bind('newPassword')} />
        <PasswordRules password={form.values.newPassword} />
        <Field label="Confirm new password" type="password" autoComplete="new-password" {...form.bind('confirmPassword')} />
        <Button type="submit" busy={form.busy}>Change password</Button>
      </form>
    </Card>
  );
}

export default function Settings() {
  const { twoFactor, refresh } = useAuth();
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-6">
        <ProfileForm />
        <Card title="Two-factor authentication" action={<Badge kind={twoFactor.enabled ? 'good' : 'warn'}>{twoFactor.enabled ? 'On' : 'Off'}</Badge>}>
          <div className="space-y-5">
            <Alert kind="success">{notice}</Alert>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              {twoFactor.enabled
                ? `Logging in needs a code from your authenticator app. You have ${twoFactor.backupCodesLeft} unused backup codes.`
                : 'Logging in needs only your password. Add a code from your phone as a second step.'}
            </p>
            {twoFactor.enabled ? (
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => setDialog('regenerate')}>Replace backup codes</Button>
                <Button variant="danger" onClick={() => setDialog('disable')}>Turn off</Button>
              </div>
            ) : <ButtonLink to="/two-factor/setup">Turn on 2FA</ButtonLink>}
          </div>
        </Card>
        <PasswordForm />
      </div>
      <TwoFactorDialogs open={dialog} onClose={() => setDialog(null)} onChanged={(message) => { setNotice(message); refresh(); }} />
    </>
  );
}
