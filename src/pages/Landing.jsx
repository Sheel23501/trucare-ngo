import { Link } from 'react-router-dom';
import { FiShield, FiHeart, FiUsers } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { homeFor } from '../services/format';
import DevSignIn from '../components/DevSignIn.jsx';
import { HelpButton } from '../components/HelplinesSheet.jsx';

const showDevSignIn = import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true';

// Landing page (6.1). Signed-in users get a link to their home (6.5); real sign-in is Phase 7.
// eslint-disable-next-line react/prop-types
const Landing = ({ apiStatus = 'checking' }) => {
  const statusLabel = { checking: 'checking…', ok: 'connected', down: 'not reachable' }[apiStatus] || apiStatus;
  const { user, role, pendingRole, signOut } = useAuth();
  const statusColor = apiStatus === 'ok' ? 'text-primary-700' : apiStatus === 'down' ? 'text-red-600' : 'text-gray-400';

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-50 to-white flex flex-col items-center justify-center px-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-primary-700 flex items-center justify-center mb-6 shadow-lg">
        <FiShield className="w-8 h-8 text-white" />
      </div>
      <h1 className="text-3xl sm:text-4xl font-extrabold text-primary-900 tracking-tight">TruCare NGO</h1>
      <p className="mt-3 max-w-md text-gray-600">
        A safe space for young people at partner centres to ask for help and talk to a trusted counsellor.
      </p>

      <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl w-full">
        {[
          { icon: <FiHeart className="w-5 h-5" />, title: 'Ask to talk', desc: 'Reach a counsellor when you need one.' },
          { icon: <FiUsers className="w-5 h-5" />, title: 'Group meets', desc: 'Join age-appropriate sessions.' },
          { icon: <FiShield className="w-5 h-5" />, title: 'Safe by design', desc: 'Consent and safeguarding first.' },
        ].map((f) => (
          <div key={f.title} className="rounded-2xl bg-white border border-primary-100 p-5 shadow-sm text-left">
            <div className="w-9 h-9 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center mb-3">{f.icon}</div>
            <h2 className="font-semibold text-primary-900">{f.title}</h2>
            <p className="text-sm text-gray-500 mt-1">{f.desc}</p>
          </div>
        ))}
      </div>

      {user && (
        <div className="mt-8 flex items-center gap-3">
          <Link to={homeFor(role, pendingRole)} className="rounded-xl bg-primary-700 text-white px-4 py-2 font-semibold hover:bg-primary-800" data-testid="go-home">Go to my space</Link>
          <button onClick={signOut} className="text-sm text-gray-500 hover:text-primary-800">Sign out</button>
        </div>
      )}
      {!user && (
        <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
          <Link to="/join" className="rounded-xl bg-primary-700 text-white px-5 py-2.5 font-semibold hover:bg-primary-800" data-testid="join-link">I have a code from my centre</Link>
          <Link to="/sign-in" className="rounded-xl border border-primary-300 text-primary-800 px-5 py-2.5 font-semibold hover:bg-primary-50" data-testid="signin-link">Sign in</Link>
        </div>
      )}
      {!user && (
        <p className="mt-4 text-sm text-gray-500">Counsellor or NGO staff? <Link to="/staff/sign-in" className="text-primary-700 font-semibold" data-testid="staff-signin-link">Staff sign in</Link></p>
      )}
      {!user && showDevSignIn && <DevSignIn />}

      <HelpButton />

      <p className="mt-10 text-xs text-gray-400">
        Backend: <span className={statusColor} data-testid="api-status">{statusLabel}</span>
      </p>
    </div>
  );
};

export default Landing;
