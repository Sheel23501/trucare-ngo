/* eslint-disable react/prop-types */
// Small shared UI pieces for the NGO screens (step 6.5), in the landing page's style.
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { FiShield, FiLogOut } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { homeFor } from '../services/format';
import { HelpButton } from './HelplinesSheet.jsx';

const ROLE_LABEL = { kid: 'Member', counsellor: 'Counsellor', safeguarding_lead: 'Safeguarding lead', ngo_admin: 'NGO admin' };
const PENDING_LABEL = 'Awaiting approval';

// Load data for one panel; each panel fails on its own, so one denied read doesn't blank a screen.
// eslint-disable-next-line react-refresh/only-export-components
export const useLoad = (fn, deps) => {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    let live = true;
    setState({ loading: true, data: null, error: null });
    Promise.resolve()
      .then(fn)
      .then((data) => live && setState({ loading: false, data, error: null }))
      .catch((error) => {
        console.error('[TruCare NGO] load failed:', error?.code || error?.message || error);
        if (live) setState({ loading: false, data: null, error });
      });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
};

export const Shell = ({ title, subtitle, back, children }) => {
  const { role, pendingRole, signOut } = useAuth();
  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-50 to-white">
      <header className="bg-white border-b border-primary-100">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-primary-700 flex items-center justify-center"><FiShield className="w-4 h-4 text-white" /></span>
            <span className="font-extrabold text-primary-900">TruCare NGO</span>
          </Link>
          {role && <span className="ml-2 text-xs rounded-full bg-primary-100 text-primary-800 px-2 py-0.5" data-testid="role-badge">{ROLE_LABEL[role] || role}</span>}
          {!role && pendingRole && <span className="ml-2 text-xs rounded-full bg-amber-100 text-amber-800 px-2 py-0.5" data-testid="role-badge">{PENDING_LABEL}</span>}
          <button onClick={signOut} className="ml-auto inline-flex items-center gap-1 text-sm text-gray-500 hover:text-primary-800" data-testid="sign-out">
            <FiLogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-6">
        {back && <Link to={back} className="text-sm text-gray-500 hover:text-primary-800" data-testid="back-link">← Back</Link>}
        <h1 className="text-2xl font-extrabold text-primary-900" data-testid="screen-title">{title}</h1>
        {subtitle && <p className="text-gray-500 mt-1">{subtitle}</p>}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
      </main>
      {role === 'kid' && <HelpButton />}
    </div>
  );
};

// A card that shows loading, error, empty or its rows.
export const Panel = ({ title, icon, state, empty = 'Nothing here yet.', testId, wide, children }) => (
  <section className={`rounded-2xl bg-white border border-primary-100 p-5 shadow-sm ${wide ? 'md:col-span-2' : ''}`} data-testid={testId}>
    <h2 className="flex items-center gap-2 font-semibold text-primary-900">
      {icon && <span className="w-8 h-8 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center">{icon}</span>}
      {title}
    </h2>
    <div className="mt-3 text-sm">
      {state?.loading && <p className="text-gray-400">Loading…</p>}
      {state?.error && <p className="text-red-600" data-testid="panel-error">Couldn’t load this right now.</p>}
      {state && !state.loading && !state.error && (Array.isArray(state.data) && state.data.length === 0
        ? <p className="text-gray-400" data-testid="panel-empty">{empty}</p>
        : children(state.data))}
    </div>
  </section>
);

export const Row = ({ children, testId }) => (
  <li className="py-2 border-b last:border-0 border-primary-50" data-testid={testId}>{children}</li>
);

// Locked mode (7.4): a kid without guardian consent can't open anything but the waiting screen
// (/kid) and the helplines sheet. The Firestore rules and the server enforce the same.
export const RequireConsent = ({ children }) => {
  const { role, consented } = useAuth();
  if (role === 'kid' && !consented) return <Navigate to="/kid" replace />;
  return children;
};

// Route guard: only these roles; everyone else goes to their own home.
// `allowPending`: also let in staff who joined but aren't approved (they see an empty dashboard).
export const RequireRole = ({ roles, allowPending = false, children }) => {
  const { user, role, pendingRole, loading } = useAuth();
  if (loading) return <p className="p-6 text-gray-400">Loading…</p>;
  if (!user) return <Navigate to="/" replace />;
  const pendingOk = allowPending && !role && pendingRole && roles.includes(pendingRole);
  if (!roles.includes(role) && !pendingOk) return <Navigate to={homeFor(role, pendingRole)} replace />;
  return children;
};
