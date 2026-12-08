// Join (steps 7.1–7.2): 1) the code from the centre, 2) date of birth + PIN, 3) the generated
// username to write down. The server checks the code, the age (12–18) and the PIN, and returns a
// custom token; the account stays locked until a guardian consents (7.3).
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithCustomToken } from 'firebase/auth';
import { FiKey, FiCheckCircle } from 'react-icons/fi';
import { auth } from '../config/firebase';
import { checkInviteCode, joinAsKid } from '../services/api';
import { AuthCard, ErrorNote, PrimaryButton } from '../components/AuthCard.jsx';
import PinInput from '../components/PinInput.jsx';

const today = () => new Date().toISOString().slice(0, 10);

const Join = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState('code'); // code → details → username
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState(null);
  const [dob, setDob] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [account, setAccount] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const submitCode = (e) => {
    e.preventDefault();
    run(async () => {
      setInvite((await checkInviteCode(code)).invite);
      setStep('details');
    });
  };

  const submitDetails = (e) => {
    e.preventDefault();
    if (pin !== pin2) { setError('The two PINs don’t match.'); return; }
    run(async () => {
      setAccount(await joinAsKid({ code, dob, pin }));
      setStep('username');
    });
  };

  const finish = () => run(async () => {
    await signInWithCustomToken(auth, account.token);
    navigate('/kid', { replace: true });
  });

  if (step === 'username') {
    return (
      <AuthCard title="You’re in!" subtitle="This is your username. Write it down somewhere safe.">
        <p className="mt-5 rounded-xl bg-primary-50 border border-primary-200 py-4 text-center font-mono text-2xl font-bold text-primary-900 tracking-wider" data-testid="new-username">
          {account.username}
        </p>
        <p className="text-sm text-gray-600 mt-4">You’ll need your username and PIN to sign in. Don’t share your PIN with anyone.</p>
        <div className="mt-5"><PrimaryButton type="button" onClick={finish} busy={busy} busyText="Opening…" data-testid="username-done">I’ve written it down</PrimaryButton></div>
        <ErrorNote>{error}</ErrorNote>
      </AuthCard>
    );
  }

  if (step === 'details') {
    return (
      <AuthCard title="About you" subtitle={`Joining ${invite.ngoName}${invite.centreName ? ` · ${invite.centreName}` : ''}`}>
        <form onSubmit={submitDetails} className="mt-5 space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-primary-900">Date of birth</span>
            <input type="date" max={today()} value={dob} onChange={(e) => setDob(e.target.value)}
              className="mt-1 w-full rounded-xl border border-primary-200 px-3 py-2.5 outline-none focus:border-primary-500" data-testid="join-dob" />
            <span className="text-xs text-gray-400">Only your age group is kept, not your birthday.</span>
          </label>
          <PinInput label="Choose a PIN (4 to 6 numbers)" value={pin} onChange={setPin} testId="join-pin" />
          <PinInput label="Type the PIN again" value={pin2} onChange={setPin2} testId="join-pin2" />
          <PrimaryButton disabled={busy || !dob || pin.length < 4 || pin2.length < 4} busy={busy} busyText="Creating your account…" data-testid="join-submit">
            Create my account
          </PrimaryButton>
        </form>
        <ErrorNote>{error}</ErrorNote>
        <button className="mt-4 text-sm text-gray-500 hover:text-primary-800" onClick={() => { setStep('code'); setError(''); }}>← Use a different code</button>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Join with your code" subtitle="Your centre gives you a code. Type it in below.">
      <form onSubmit={submitCode} className="mt-5 space-y-3">
        <label className="block">
          <span className="text-sm font-medium text-primary-900">Code</span>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-primary-200 px-3 focus-within:border-primary-500">
            <FiKey className="text-primary-500" />
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="TC-KIDS-001" autoCapitalize="characters"
              autoComplete="off" spellCheck={false} maxLength={40} className="w-full py-2.5 outline-none font-mono uppercase tracking-wide" data-testid="invite-code" />
          </div>
        </label>
        <PrimaryButton disabled={busy || !code.trim()} busy={busy} busyText="Checking…" data-testid="invite-check">Check code</PrimaryButton>
      </form>
      <ErrorNote testId="invite-error">{error}</ErrorNote>
      {invite && step === 'code' && (
        <p className="mt-4 flex items-center gap-2 text-sm text-primary-800" data-testid="invite-ok"><FiCheckCircle /> Code accepted</p>
      )}
      <p className="mt-6 text-sm text-gray-500">Already joined? <Link to="/sign-in" className="text-primary-700 font-semibold">Sign in</Link></p>
    </AuthCard>
  );
};

export default Join;
