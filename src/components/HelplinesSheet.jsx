/* eslint-disable react/prop-types */
// Helplines sheet (step 7.4): always reachable from every kid screen, including locked mode.
// Numbers are static (src/config/helplines.js) so they never depend on data the kid may not read.
import { useEffect, useState } from 'react';
import { FiPhone, FiX, FiLifeBuoy } from 'react-icons/fi';
import { HELPLINES } from '../config/helplines';

export const HelplinesSheet = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="helplines-title" data-testid="helplines-sheet"
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 id="helplines-title" className="text-lg font-extrabold text-primary-900">Need help right now?</h2>
          <button onClick={onClose} aria-label="Close" className="p-1 text-gray-400 hover:text-gray-700" data-testid="helplines-close"><FiX className="w-5 h-5" /></button>
        </div>
        <p className="text-sm text-gray-600 mt-1">These are free to call. You don’t need to give your name.</p>
        <ul className="mt-4 space-y-2">
          {HELPLINES.map((h) => (
            <li key={h.number}>
              <a href={`tel:${h.number}`} className="flex items-center gap-3 rounded-2xl border border-primary-100 bg-primary-50 px-4 py-3 hover:border-primary-400" data-testid="helpline">
                <span className="w-10 h-10 rounded-xl bg-primary-700 text-white flex items-center justify-center"><FiPhone /></span>
                <span>
                  <span className="block font-semibold text-primary-900">{h.name} · {h.number}</span>
                  <span className="block text-xs text-gray-500">{h.note}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500 mt-4">If you are in danger right now, call 112.</p>
      </div>
    </div>
  );
};

// Floating "Help" button that opens the sheet.
export const HelpButton = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} data-testid="help-button"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-red-600 text-white px-4 py-2.5 font-semibold shadow-lg hover:bg-red-700">
        <FiLifeBuoy /> Help
      </button>
      <HelplinesSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
};
