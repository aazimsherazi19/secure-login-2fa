import { CircleCheck, CircleX } from 'lucide-react';

const METHODS = { password: 'Password', totp: 'Password and authenticator code', backup_code: 'Password and backup code' };
const REASONS = { wrong_password: 'Wrong password', wrong_code: 'Wrong verification code', account_locked: 'Blocked while the account was locked' };
const format = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const formatDate = (value) => format.format(new Date(value));

export default function ActivityList({ items, empty = 'No logins recorded yet.' }) {
  if (!items.length) return <p className="py-6 text-sm text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => (
        <li key={item.id} className="flex gap-3 py-3.5 first:pt-0 last:pb-0">
          {item.successful
            ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
            : <CircleX className="mt-0.5 size-5 shrink-0 text-bad" aria-hidden />}
          <div className="grid min-w-0 flex-1 gap-x-6 gap-y-0.5 sm:grid-cols-[1fr_auto]">
            <p className="font-semibold">{item.successful ? 'Logged in' : 'Login failed'}</p>
            <time dateTime={item.at} className="text-sm text-muted sm:text-right">{formatDate(item.at)}</time>
            <p className="text-sm text-muted">{item.successful ? METHODS[item.method] : REASONS[item.failureReason]}</p>
            <p className="text-sm text-muted sm:text-right">{item.device}, <span className="font-mono text-[0.8125rem]">{item.ip}</span></p>
          </div>
        </li>
      ))}
    </ul>
  );
}
