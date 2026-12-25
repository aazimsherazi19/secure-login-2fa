import { useNavigate } from 'react-router';
import { AuthPage } from '../components/layouts.jsx';
import PasswordRules from '../components/PasswordRules.jsx';
import { Alert, Button, Field, TextLink } from '../components/ui.jsx';
import { useForm } from '../components/useForm.js';
import { register } from '../services/auth.js';

export default function Register() {
  const navigate = useNavigate();
  const form = useForm({ fullName: '', email: '', password: '', confirmPassword: '' }, async (values) => {
    const { message } = await register(values);
    navigate('/login', { state: { notice: message, email: values.email } });
  });
  return (
    <AuthPage title="Create your account" footer={<>Already have an account? <TextLink to="/login">Log in</TextLink></>}>
      <form onSubmit={form.onSubmit} noValidate className="space-y-5">
        <Alert>{form.error}</Alert>
        <Field label="Full name" autoComplete="name" autoFocus {...form.bind('fullName')} />
        <Field label="Email address" type="email" autoComplete="email" {...form.bind('email')} />
        <Field label="Password" type="password" autoComplete="new-password" {...form.bind('password')} />
        <PasswordRules password={form.values.password} />
        <Field label="Confirm password" type="password" autoComplete="new-password" {...form.bind('confirmPassword')} />
        <Button type="submit" busy={form.busy} className="w-full">Create account</Button>
      </form>
    </AuthPage>
  );
}
