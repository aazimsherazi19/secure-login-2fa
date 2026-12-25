import { LogOut, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Button, Loading } from './ui.jsx';

export const Logo = ({ to = '/' }) => (
  <Link to={to} className="flex items-center gap-2.5 font-extrabold tracking-tight">
    <ShieldCheck className="size-6 text-cyan" aria-hidden />Secure Login
  </Link>
);

export function useTitle(title) {
  useEffect(() => { document.title = `${title} | Secure Login`; }, [title]);
}

function Offline() {
  const { refresh } = useAuth();
  return (
    <div className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-4">
      <Alert>Cannot reach the server. Check that the API and MySQL are running.</Alert>
      <Button onClick={refresh}>Try again</Button>
    </div>
  );
}

/** Convenience only. The API checks the session on every request. */
export function RequireAuth() {
  const { user, status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (status === 'offline') return <Offline />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <AppLayout />;
}

export function GuestOnly() {
  const { user, status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Loading />;
  if (user) return <Navigate to={location.state?.from ?? '/dashboard'} replace />;
  return <Outlet />;
}

function AppLayout() {
  const { user, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onLogout = async () => {
    setBusy(true);
    setError('');
    try {
      await logout();
    } catch (failure) {
      setError(`You are still logged in. ${failure.message}`);
      setBusy(false);
    }
  };
  const links = [['/dashboard', 'Dashboard'], ['/history', 'Login history'], ['/settings', 'Settings']];
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-8 px-4 sm:px-6">
          <div className="py-4"><Logo to="/dashboard" /></div>
          <nav aria-label="Main" className="order-last -mx-1 flex w-full gap-1 sm:order-none sm:w-auto">
            {links.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `border-b-2 px-3 py-3 text-sm font-semibold sm:py-5 ${isActive ? 'border-cyan text-text' : 'border-transparent text-muted hover:text-text'}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <span className="hidden max-w-44 truncate text-sm text-muted md:block">{user.fullName}</span>
            <Button variant="secondary" className="px-3.5" busy={busy} onClick={onLogout}>
              {!busy && <LogOut className="size-4" aria-hidden />}Log out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {error && <div className="mb-6"><Alert>{error}</Alert></div>}
        <Outlet />
      </main>
    </div>
  );
}

export function AuthPage({ title, intro, children, footer }) {
  useTitle(title);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6"><Logo /></header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-6 pb-16 sm:pt-12">
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {intro && <p className="mt-2 leading-relaxed text-muted">{intro}</p>}
        <div className="mt-7 rounded-xl border border-line bg-panel p-5 sm:p-7">{children}</div>
        {footer && <p className="mt-6 text-sm text-muted">{footer}</p>}
      </main>
    </div>
  );
}

export function PageHeader({ title, children }) {
  useTitle(title);
  return (
    <div className="mb-7">
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      {children && <p className="mt-2 max-w-2xl leading-relaxed text-muted">{children}</p>}
    </div>
  );
}
