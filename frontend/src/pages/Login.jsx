import { useLocation, useNavigate } from 'react-router';
import { AuthPage } from '../components/layouts.jsx';
import { Alert, Button, Field, TextLink } from '../components/ui.jsx';
import { useForm } from '../components/useForm.js';
import { useAuth } from '../context/AuthContext.jsx';
import { login } from '../services/auth.js';

export default function Login() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const form = useForm({ email: state?.email ?? '', password: '' }, async (values) => {
    const { status } = await login(values);
    // Once the account loads, the guest route forwards to the page that was asked for.
    if (status === 'two_factor_required') navigate('/verify', { state: { from: state?.from } });
    else await refresh();
  });
  return (
    <AuthPage title="Log in" footer={<>New here? <TextLink to="/register">Create an account</TextLink></>}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        {!form.error && <Alert kind={state?.noticeKind ?? 'success'}>{state?.notice}</Alert>}
        <Alert>{form.error}</Alert>
        <Field label="Email address" type="email" autoComplete="username" autoFocus={!state?.email} {...form.bind('email')} />
        <Field label="Password" type="password" autoComplete="current-password" autoFocus={Boolean(state?.email)} {...form.bind('password')} />
        <Button type="submit" busy={form.busy} className="w-full">Log in</Button>
        <p className="text-sm"><TextLink to="/forgot-password">Forgot your password?</TextLink></p>
      </form>
    </AuthPage>
  );
}
