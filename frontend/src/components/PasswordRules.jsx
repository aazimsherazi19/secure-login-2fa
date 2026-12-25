import { Check, Circle } from 'lucide-react';

const rules = [
  ['10 characters or more', (p) => p.length >= 10],
  ['Upper and lower case letters', (p) => /[a-z]/.test(p) && /[A-Z]/.test(p)],
  ['A number', (p) => /\d/.test(p)],
  ['A symbol', (p) => /[^A-Za-z0-9]/.test(p)],
];

/** A guide while typing. The server applies the same rules. */
export default function PasswordRules({ password }) {
  return (
    <ul className="grid gap-1.5 text-sm sm:grid-cols-2" aria-label="Password requirements">
      {rules.map(([label, test]) => {
        const met = test(password);
        return (
          <li key={label} className={`flex items-center gap-2 ${met ? 'text-good' : 'text-muted'}`}>
            {met ? <Check className="size-4 shrink-0" aria-hidden /> : <Circle className="size-4 shrink-0 p-0.5" aria-hidden />}
            {label}<span className="sr-only">{met ? ' (met)' : ' (not met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}
