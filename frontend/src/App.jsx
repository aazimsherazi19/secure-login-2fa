import { Route, Routes } from 'react-router';
import { GuestOnly, RequireAuth } from './components/layouts.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import LoginHistory from './pages/LoginHistory.jsx';
import NotFound from './pages/NotFound.jsx';
import Register from './pages/Register.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Settings from './pages/Settings.jsx';
import TwoFactorSetup from './pages/TwoFactorSetup.jsx';
import VerifyTwoFactor from './pages/VerifyTwoFactor.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<GuestOnly />}>
        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />
        <Route path="/verify" element={<VerifyTwoFactor />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/history" element={<LoginHistory />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/two-factor/setup" element={<TwoFactorSetup />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
