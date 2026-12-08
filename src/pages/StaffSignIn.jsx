// Staff sign-in with email + password (step 7.5): counsellors, safeguarding leads, NGO admins.
// Kids never use this; they sign in with username + PIN (/sign-in).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../config/firebase';
import { homeFor } from '../services/format';
import { AuthCard, ErrorNote, PrimaryButton } from '../components/AuthCard.jsx';

const field = 'mt-1 w-full rounded-xl border border-primary-200 px-3 py-2.5 outline-none focus:border-primary-500';

// Firebase error codes → plain words. Wrong email and wrong password get the same message.
const message = (code) => ({
  'auth/invalid-credential': 'Email or password is wrong.',
  'auth/wrong-password': 'Email or password is wrong.',
  'auth/user-not-found': 'Email or password is wrong.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/too-many-requests': 'Too many tries. Please wait a few minutes and try again.',
  'auth/user-disabled': 'This account is turned off. Please talk to your NGO admin.',
}[code] || 'Couldn’t sign in. Please try again.');

const StaffSignIn = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNote('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const { claims } = await cred.user.getIdTokenResult();
      if (claims.role === 'kid') { await auth.signOut(); throw Object.assign(new Error(), { code: 'auth/invalid-credential' }); }
      navigate(homeFor(claims.role, claims.pendingRole), { replace: true });
    } catch (err) {
      setError(message(err.code));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    setError('');
    if (!email.trim()) { setError('Type your email first, then tap “Forgot password”.'); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); } catch { /* same answer either way */ }
    setNote('If that email has an account, a reset link is on its way.');
  };

  return (
    <AuthCard title="Staff sign in" subtitle="For counsellors and NGO staff.">
      <form onSubmit={submit} className="mt-5 space-y-3">
        <label className="block"><span className="text-sm font-medium text-primary-900">Email</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className={field} data-testid="staff-signin-email" /></label>
        <label className="block"><span className="text-sm font-medium text-primary-900">Password</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={field} data-testid="staff-signin-password" /></label>
        <PrimaryButton disabled={busy || !email.trim() || !password} busy={busy} busyText="Signing in…" data-testid="staff-signin-submit">Sign in</PrimaryButton>
      </form>
      <ErrorNote>{error}</ErrorNote>
      {note && <p className="mt-4 text-sm text-primary-800" data-testid="staff-note">{note}</p>}
      <button onClick={forgot} className="mt-4 text-sm text-gray-500 hover:text-primary-800" data-testid="staff-forgot">Forgot password?</button>
      <p className="mt-2 text-sm text-gray-500">Have a staff invite? <Link to="/staff/join" className="text-primary-700 font-semibold">Join as a counsellor</Link></p>
    </AuthCard>
  );
};

export default StaffSignIn;
