// Kid chooses a new PIN after a counsellor/admin reset it (step 7.5). Works in locked mode too.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { changeMyPin } from '../services/api';
import { AuthCard, ErrorNote, PrimaryButton } from '../components/AuthCard.jsx';
import PinInput from '../components/PinInput.jsx';

const NewPin = () => {
  const navigate = useNavigate();
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (pin !== pin2) { setError('The two PINs don’t match.'); return; }
    setBusy(true);
    try {
      await changeMyPin(pin);
      navigate('/kid', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Choose a new PIN" subtitle="Your PIN was reset. Pick a new one only you know.">
      <form onSubmit={submit} className="mt-5 space-y-4">
        <PinInput label="New PIN (4 to 6 numbers)" value={pin} onChange={setPin} testId="new-pin" />
        <PinInput label="Type it again" value={pin2} onChange={setPin2} testId="new-pin2" />
        <PrimaryButton disabled={busy || pin.length < 4 || pin2.length < 4} busy={busy} busyText="Saving…" data-testid="new-pin-submit">Save my PIN</PrimaryButton>
      </form>
      <ErrorNote>{error}</ErrorNote>
    </AuthCard>
  );
};

export default NewPin;
