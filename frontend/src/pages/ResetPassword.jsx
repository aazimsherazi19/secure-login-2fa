import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { AuthPage } from '../components/layouts.jsx';
import PasswordRules from '../components/PasswordRules.jsx';
import { Alert, Button, ButtonLink, Field } from '../components/ui.jsx';
import { useForm } from '../components/useForm.js';
import { useAuth } from '../context/AuthContext.jsx';
import { resetPassword } from '../services/auth.js';

export default function ResetPassword() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
  // Take the token out of the address bar and browser history.
  useEffect(() => { window.history.replaceState(window.history.state, '', window.location.pathname); }, []);

  const form = useForm({ password: '', confirmPassword: '' }, async (values) => {
    const { message } = await resetPassword({ token, ...values });
    await refresh();
    navigate('/login', { replace: true, state: { notice: message } });
  });
  return (
    <AuthPage title="Choose a new password" intro="You will be logged out on every device.">
      {token ? (
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          <Alert>{form.error}</Alert>
          <Field label="New password" type="password" autoComplete="new-password" autoFocus {...form.bind('password')} />
          <PasswordRules password={form.values.password} />
          <Field label="Confirm new password" type="password" autoComplete="new-password" {...form.bind('confirmPassword')} />
          <Button type="submit" busy={form.busy} className="w-full">Change password</Button>
        </form>
      ) : (
        <div className="space-y-5">
          <Alert>This page needs the link from your reset email.</Alert>
          <ButtonLink to="/forgot-password">Request a new link</ButtonLink>
        </div>
      )}
    </AuthPage>
  );
}
