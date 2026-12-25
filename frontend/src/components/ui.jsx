import { AlertTriangle, CheckCircle2, Eye, EyeOff, Info, LoaderCircle } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

const buttonStyles = {
  primary: 'bg-brand text-white hover:bg-brand-hover',
  secondary: 'border border-line bg-raised text-text hover:border-muted',
  danger: 'border border-bad/50 text-bad hover:bg-bad/10',
};
const buttonBase =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold transition-colors disabled:opacity-60';

export function Button({ variant = 'primary', busy = false, className = '', children, ...props }) {
  return (
    <button type="button" {...props} disabled={busy || props.disabled} className={`${buttonBase} ${buttonStyles[variant]} ${className}`}>
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export const ButtonLink = ({ variant = 'primary', className = '', ...props }) => (
  <Link {...props} className={`${buttonBase} ${buttonStyles[variant]} ${className}`} />
);
export const TextLink = ({ className = '', ...props }) => (
  <Link {...props} className={`font-semibold text-link underline-offset-4 hover:underline ${className}`} />
);
export const TextButton = ({ className = '', ...props }) => (
  <button type="button" {...props} className={`font-semibold text-link underline-offset-4 hover:underline ${className}`} />
);

export function Field({ label, error, hint, type = 'text', className = '', ...props }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`h-11 w-full rounded-lg border bg-ink px-3.5 text-base placeholder:text-muted/60 ${isPassword ? 'pr-12' : ''} ${error ? 'border-bad' : 'border-line hover:border-muted'}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-text"
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {(error || hint) && <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-bad' : 'text-muted'}`}>{error || hint}</p>}
    </div>
  );
}

const alertStyles = {
  error: ['border-bad/40 bg-bad/10', 'text-bad', AlertTriangle],
  success: ['border-good/40 bg-good/10', 'text-good', CheckCircle2],
  warning: ['border-warn/40 bg-warn/10', 'text-warn', AlertTriangle],
  info: ['border-line bg-raised', 'text-cyan', Info],
};
export function Alert({ kind = 'error', children }) {
  if (!children) return null;
  const [box, tone, Icon] = alertStyles[kind];
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-lg border px-4 py-3 text-sm leading-relaxed ${box}`}>
      <Icon className={`mt-0.5 size-4 shrink-0 ${tone}`} aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`rounded-xl border border-line bg-panel p-5 sm:p-6 ${className}`}>
    {(title || action) && (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);

export function Badge({ kind, children }) {
  const tone = { good: 'bg-good/15 text-good', warn: 'bg-warn/15 text-warn', bad: 'bg-bad/15 text-bad' }[kind];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{children}</span>;
}

export function Dialog({ open, title, onClose, children }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-6 text-text backdrop:bg-ink/80"
    >
      <h2 id={titleId} className="mb-3 text-xl font-bold">{title}</h2>
      {open && children}
    </dialog>
  );
}

export const Loading = ({ label = 'Loading' }) => (
  <div role="status" className="grid min-h-60 place-items-center text-muted">
    <span className="flex items-center gap-3 text-sm"><LoaderCircle className="size-5 animate-spin" aria-hidden />{label}</span>
  </div>
);
