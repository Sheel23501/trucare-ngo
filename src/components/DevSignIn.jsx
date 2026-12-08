// DEV ONLY (step 6.5): pick a seeded emulator account. Shown only with
// VITE_USE_FIREBASE_EMULATORS=true and only if the server offers /api/dev/accounts (Auth emulator,
// not production). Real sign-in: kid PIN (7.2), counsellor email (7.5).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithCustomToken } from 'firebase/auth';
import { auth } from '../config/firebase';
import { homeFor } from '../services/format';

const LABEL = { kid: 'Kid', counsellor: 'Counsellor', safeguarding_lead: 'Safeguarding lead', ngo_admin: 'NGO admin' };

const DevSignIn = () => {
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    fetch('/api/dev/accounts').then((r) => (r.ok ? r.json() : [])).then(setAccounts).catch(() => setAccounts([]));
  }, []);

  const signInAs = async (a) => {
    setError('');
    try {
      const r = await fetch('/api/dev/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: a.uid }) });
      if (!r.ok) throw new Error('sign-in refused');
      await signInWithCustomToken(auth, (await r.json()).token);
      navigate(homeFor(a.role));
    } catch (e) {
      setError(e.message);
    }
  };

  if (!accounts?.length) return null;
  return (
    <div className="mt-8 w-full max-w-2xl rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-4 text-left" data-testid="dev-sign-in">
      <p className="text-xs font-semibold text-amber-800">Developer sign-in (emulator only — real sign-in comes in Phase 7)</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {accounts.map((a) => (
          <button key={a.uid} onClick={() => signInAs(a)} data-uid={a.uid}
            className="rounded-lg bg-white border border-amber-200 px-3 py-1.5 text-sm text-gray-700 hover:border-primary-400">
            {a.name} <span className="text-xs text-gray-400">{LABEL[a.role] || a.role}{a.role === 'kid' && !a.consented ? ', no consent' : ''}</span>
          </button>
        ))}
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
};

export default DevSignIn;
