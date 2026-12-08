/* eslint-disable react/prop-types */
// Numeric PIN box (step 7.2): digits only, hidden, numeric keypad on phones.
const PinInput = ({ value, onChange, label, testId, autoComplete = 'new-password' }) => (
  <label className="block">
    <span className="text-sm font-medium text-primary-900">{label}</span>
    <input
      type="password"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={6}
      autoComplete={autoComplete}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      className="mt-1 w-full rounded-xl border border-primary-200 px-3 py-2.5 outline-none focus:border-primary-500 font-mono tracking-[0.5em]"
      data-testid={testId}
    />
  </label>
);

export default PinInput;
