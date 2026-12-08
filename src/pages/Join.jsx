// Join, step 1: the kid types the code from their centre (step 7.1). The server checks it and
// says clearly why a code can't be used. Choosing a PIN and creating the account is step 7.2.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiShield, FiKey, FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import { checkInviteCode } from '../services/api';

const Join = () => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invite, setInvite] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInvite(null);
    try {
      setInvite((await checkInviteCode(code)).invite);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-primary-50 to-white flex flex-col items-center px-6 py-12">
      <Link to="/" className="flex items-center gap-2 mb-8">
        <span className="w-10 h-10 rounded-xl bg-primary-700 flex items-center justify-center"><FiShield className="w-5 h-5 text-white" /></span>
        <span className="text-xl font-extrabold text-primary-900">TruCare NGO</span>
      </Link>

      <div className="w-full max-w-sm rounded-2xl bg-white border border-primary-100 p-6 shadow-sm">
        <h1 className="text-xl font-extrabold text-primary-900">Join with your code</h1>
        <p className="text-sm text-gray-500 mt-1">Your centre gives you a code. Type it in below.</p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          <label className="block">
            <span className="text-sm font-medium text-primary-900">Code</span>
            <div className="mt-1 flex items-center gap-2 rounded-xl border border-primary-200 px-3 focus-within:border-primary-500">
              <FiKey className="text-primary-500" />
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="TC-KIDS-001"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                className="w-full py-2.5 outline-none font-mono uppercase tracking-wide"
                data-testid="invite-code"
              />
            </div>
          </label>
          <button
            type="submit"
            disabled={busy || !code.trim()}
            className="w-full rounded-xl bg-primary-700 text-white py-2.5 font-semibold hover:bg-primary-800 disabled:opacity-50"
            data-testid="invite-check"
          >
            {busy ? 'Checking…' : 'Check code'}
          </button>
        </form>

        {error && (
          <p className="mt-4 flex gap-2 rounded-xl bg-red-50 text-red-700 text-sm p-3" role="alert" data-testid="invite-error">
            <FiAlertCircle className="mt-0.5 shrink-0" /> {error}
          </p>
        )}
        {invite && (
          <div className="mt-4 rounded-xl bg-primary-50 text-primary-900 text-sm p-3" data-testid="invite-ok">
            <p className="flex items-center gap-2 font-semibold"><FiCheckCircle /> Code accepted</p>
            <p className="mt-1">You’re joining <strong>{invite.ngoName}</strong>{invite.centreName ? <> · {invite.centreName}</> : null}.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Join;
