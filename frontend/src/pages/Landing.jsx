import { KeyRound, LockKeyhole, Smartphone } from 'lucide-react';
import { Logo, useTitle } from '../components/layouts.jsx';
import { ButtonLink } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const steps = [
  [KeyRound, 'Password', 'Compared with a bcrypt hash. The password itself is never stored.'],
  [Smartphone, 'Code from your phone', 'Changes every 30 seconds and is accepted once.'],
  [LockKeyhole, 'Session opens', 'Only now can your account be reached.'],
];
const details = [
  ['If someone copies the database', 'Passwords are hashed with bcrypt. Authenticator secrets are encrypted with AES-256-GCM, using a key kept outside the database.'],
  ['If someone guesses passwords', 'Five failures lock the account for 15 minutes, and repeated failures from one network are blocked.'],
  ['If you lose your phone', 'Ten backup codes get you back in. Each works once, and you can replace the set at any time.'],
  ['If something looks wrong', 'Your login history shows every attempt with its time, address and browser.'],
];

export default function Landing() {
  useTitle('Two-factor authentication');
  const { user } = useAuth();
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <Logo />
        {user
          ? <ButtonLink to="/dashboard" variant="secondary">Dashboard</ButtonLink>
          : <ButtonLink to="/login" variant="secondary">Log in</ButtonLink>}
      </header>
      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        <section className="grid items-center gap-12 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div>
            <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight sm:text-5xl">
              A stolen password is not enough to get in
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted">
              Secure Login asks for your password and then for a code that only your phone can produce.
            </p>
            {!user && <ButtonLink to="/register" className="mt-8">Create an account</ButtonLink>}
          </div>
          <ol className="rounded-xl border border-line bg-panel p-6 sm:p-7" aria-label="How a login works">
            {steps.map(([Icon, title, text], i) => (
              <li key={title} className="relative flex gap-4 pb-7 last:pb-0">
                {i < steps.length - 1 && <span aria-hidden className="absolute top-11 bottom-0 left-[1.3rem] w-px bg-line" />}
                <span className={`grid size-11 shrink-0 place-items-center rounded-lg ${i === 2 ? 'bg-brand text-white' : 'bg-raised text-cyan'}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h2 className="font-bold">{title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="border-t border-line py-12 lg:py-16">
          <h2 className="text-2xl font-extrabold tracking-tight">What it protects you from</h2>
          <dl className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {details.map(([term, text]) => (
              <div key={term}>
                <dt className="font-bold">{term}</dt>
                <dd className="mt-1.5 leading-relaxed text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="border-t border-line">
        <p className="mx-auto max-w-5xl px-4 py-6 text-sm text-muted sm:px-6">
          Information Security semester project by Muhammad Aazim (70269) and Amna Ghafoor (70265)
        </p>
      </footer>
    </div>
  );
}
