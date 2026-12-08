// Counsellor join (step 7.5): only with a staff invite from the NGO admin. The account starts
// pending (no role claim) and sees an empty dashboard until the admin approves it.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../config/firebase';
import { checkInviteCode, joinAsCounsellor } from '../services/api';
import { AuthCard, ErrorNote, PrimaryButton } from '../components/AuthCard.jsx';

const field = 'mt-1 w-full rounded-xl border border-primary-200 px-3 py-2.5 outline-none focus:border-primary-500';

const StaffJoin = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ code: '', name: '', email: '', password: '', password2: '' });
  const [invite, setInvite] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const checkCode = (e) => {
    e.preventDefault();
    run(async () => setInvite((await checkInviteCode(form.code, 'counsellor')).invite));
  };

  const submit = (e) => {
    e.preventDefault();
    if (form.password !== form.password2) { setError('The two passwords don’t match.'); return; }
    run(async () => {
      await joinAsCounsellor(form);
      await signInWithEmailAndPassword(auth, form.email.trim(), form.password);
      navigate('/counsellor', { replace: true });
    });
  };

  if (!invite) {
    return (
      <AuthCard title="Join as a counsellor" subtitle="Use the staff invite code from your NGO admin.">
        <form onSubmit={checkCode} className="mt-5 space-y-3">
          <label className="block">
            <span className="text-sm font-medium text-primary-900">Staff invite code</span>
            <input value={form.code} onChange={set('code')} placeholder="TC-STAFF-XXXXXX" autoCapitalize="characters" autoComplete="off"
              spellCheck={false} maxLength={40} className={`${field} font-mono uppercase`} data-testid="staff-code" />
          </label>
          <PrimaryButton disabled={busy || !form.code.trim()} busy={busy} busyText="Checking…" data-testid="staff-code-check">Check code</PrimaryButton>
        </form>
        <ErrorNote>{error}</ErrorNote>
        <p className="mt-6 text-sm text-gray-500">Already have an account? <Link to="/staff/sign-in" className="text-primary-700 font-semibold">Sign in</Link></p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Your details" subtitle={`Joining ${invite.ngoName} as a counsellor`}>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <label className="block"><span className="text-sm font-medium text-primary-900">Full name</span>
          <input value={form.name} onChange={set('name')} autoComplete="name" maxLength={80} className={field} data-testid="staff-name" /></label>
        <label className="block"><span className="text-sm font-medium text-primary-900">Work email</span>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" maxLength={200} className={field} data-testid="staff-email" /></label>
        <label className="block"><span className="text-sm font-medium text-primary-900">Password (at least 10 characters)</span>
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" className={field} data-testid="staff-password" /></label>
        <label className="block"><span className="text-sm font-medium text-primary-900">Password again</span>
          <input type="password" value={form.password2} onChange={set('password2')} autoComplete="new-password" className={field} data-testid="staff-password2" /></label>
        <PrimaryButton disabled={busy || !form.name.trim() || !form.email.trim() || form.password.length < 10} busy={busy} busyText="Creating account…" data-testid="staff-join-submit">
          Create account
        </PrimaryButton>
      </form>
      <ErrorNote>{error}</ErrorNote>
      <p className="mt-4 text-xs text-gray-500">Your NGO admin approves new counsellors before you can see any young people.</p>
    </AuthCard>
  );
};

export default StaffJoin;
