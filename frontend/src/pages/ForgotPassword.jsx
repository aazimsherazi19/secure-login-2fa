import { useState } from 'react';
import { AuthPage } from '../components/layouts.jsx';
import { Alert, Button, Field, TextLink } from '../components/ui.jsx';
import { useForm } from '../components/useForm.js';
import { forgotPassword } from '../services/auth.js';

export default function ForgotPassword() {
  const [sent, setSent] = useState('');
  const form = useForm({ email: '' }, async ({ email }) => setSent((await forgotPassword(email)).message));
  return (
    <AuthPage
      title="Reset your password"
      intro="Enter your email and we will send a link that works once, for 30 minutes."
      footer={<TextLink to="/login">Back to log in</TextLink>}
    >
      {sent ? <Alert kind="success">{sent}</Alert> : (
        <form onSubmit={form.onSubmit} noValidate className="space-y-5">
          <Alert>{form.error}</Alert>
          <Field label="Email address" type="email" autoComplete="email" autoFocus {...form.bind('email')} />
          <Button type="submit" busy={form.busy} className="w-full">Send reset link</Button>
        </form>
      )}
    </AuthPage>
  );
}
