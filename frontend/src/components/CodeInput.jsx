import { useId } from 'react';

/** One real input drawn as six boxes, so paste, autofill and screen readers work normally. */
export default function CodeInput({ value, onChange, onComplete, error, label = 'Six-digit code', autoFocus }) {
  const id = useId();
  const update = (event) => {
    const next = event.target.value.replace(/\D/g, '').slice(0, 6);
    onChange(next);
    if (next.length === 6 && value.length < 6) onComplete?.(next);
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <div className="group relative max-w-sm">
        <div aria-hidden className="grid grid-cols-6 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className={`grid h-14 place-items-center rounded-lg border bg-ink font-mono text-2xl font-semibold ${error ? 'border-bad' : 'border-line'} ${i === Math.min(value.length, 5) ? 'group-focus-within:border-cyan group-focus-within:ring-1 group-focus-within:ring-cyan' : ''}`}
            >
              {value[i] ?? ''}
            </span>
          ))}
        </div>
        <input
          id={id}
          value={value}
          onChange={update}
          autoFocus={autoFocus}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="absolute inset-0 w-full cursor-text opacity-0"
        />
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-bad">{error}</p>}
    </div>
  );
}
