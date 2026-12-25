import { useEffect, useState } from 'react';
import ActivityList from '../components/ActivityList.jsx';
import { PageHeader } from '../components/layouts.jsx';
import { Alert, Button, Card, Loading } from '../components/ui.jsx';
import { getLoginHistory } from '../services/account.js';

const filters = [['all', 'All'], ['success', 'Successful'], ['failure', 'Failed']];

export default function LoginHistory() {
  const [view, setView] = useState({ page: 1, result: 'all' });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true; // Ignores a slow answer after the filter has changed.
    setError('');
    getLoginHistory(view.page, view.result)
      .then((next) => active && setData(next))
      .catch((failure) => active && setError(failure.message));
    return () => { active = false; };
  }, [view]);

  return (
    <>
      <PageHeader title="Login history">If you see a login you do not recognise, change your password and turn on two-factor authentication.</PageHeader>
      <div role="group" aria-label="Filter logins" className="mb-5 flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
          <button
            key={value} type="button" aria-pressed={view.result === value}
            onClick={() => setView({ page: 1, result: value })}
            className={`min-h-10 rounded-lg border px-4 text-sm font-semibold ${view.result === value ? 'border-cyan bg-raised' : 'border-line text-muted hover:text-text'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <Alert>{error}</Alert>
      {!error && (data ? (
        <Card>
          <ActivityList items={data.items} empty={view.result === 'failure' ? 'No failed logins.' : 'No logins recorded yet.'} />
          {data.pageCount > 1 && (
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-5 text-sm">
              <Button variant="secondary" disabled={data.page <= 1} onClick={() => setView({ ...view, page: data.page - 1 })}>Newer</Button>
              <span className="text-muted">Page {data.page} of {data.pageCount}</span>
              <Button variant="secondary" disabled={data.page >= data.pageCount} onClick={() => setView({ ...view, page: data.page + 1 })}>Older</Button>
            </div>
          )}
        </Card>
      ) : <Loading />)}
    </>
  );
}
