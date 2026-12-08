// Kid sign-in with username + PIN (step 7.2). The server checks the PIN (5 wrong tries → paused
// for 15 minutes) and returns a Firebase custom token. Staff email sign-in is step 7.5.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '../config/firebase';
import { signInAsKid } from '../services/api';
import { AuthCard, ErrorNote, PrimaryButton } from '../components/AuthCard.jsx';
import PinInput from '../components/PinInput.jsx';

const SignIn = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, mustChangePin } = await signInAsKid({ username, pin });
      await signInWithCustomToken(auth, token);
      // after a counsellor/admin reset the PIN (7.5), the kid picks a new one first
      navigate(mustChangePin ? '/kid/new-pin' : '/kid', { replace: true });
    } catch (err) {
      setError(err.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Sign in" subtitle="Use the username you wrote down and your PIN.">
      <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-primary-900">Username</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="tc-12345" autoCapitalize="none"
            autoComplete="username" spellCheck={false} maxLength={20}
            className="mt-1 w-full rounded-xl border border-primary-200 px-3 py-2.5 outline-none focus:border-primary-500 font-mono" data-testid="signin-username" />
        </label>
        <PinInput label="PIN" value={pin} onChange={setPin} testId="signin-pin" autoComplete="current-password" />
        <PrimaryButton disabled={busy || !username.trim() || pin.length < 4} busy={busy} busyText="Signing in…" data-testid="signin-submit">Sign in</PrimaryButton>
      </form>
      <ErrorNote>{error}</ErrorNote>
      <p className="mt-6 text-sm text-gray-500">Forgot your PIN? Ask your counsellor or centre to reset it.</p>
      <p className="mt-2 text-sm text-gray-500">New here? <Link to="/join" className="text-primary-700 font-semibold">Join with a code</Link></p>
    </AuthCard>
  );
};

export default SignIn;
