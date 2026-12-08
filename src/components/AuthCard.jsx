/* eslint-disable react/prop-types */
// Centered card layout shared by the join and sign-in screens.
import { Link } from 'react-router-dom';
import { FiShield, FiAlertCircle } from 'react-icons/fi';

export const AuthCard = ({ title, subtitle, children }) => (
  <div className="min-h-screen bg-gradient-to-b from-primary-50 to-white flex flex-col items-center px-6 py-12">
    <Link to="/" className="flex items-center gap-2 mb-8">
      <span className="w-10 h-10 rounded-xl bg-primary-700 flex items-center justify-center"><FiShield className="w-5 h-5 text-white" /></span>
      <span className="text-xl font-extrabold text-primary-900">TruCare NGO</span>
    </Link>
    <div className="w-full max-w-sm rounded-2xl bg-white border border-primary-100 p-6 shadow-sm">
      <h1 className="text-xl font-extrabold text-primary-900" data-testid="auth-title">{title}</h1>
      {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
      {children}
    </div>
  </div>
);

export const ErrorNote = ({ children, testId = 'auth-error' }) => (children ? (
  <p className="mt-4 flex gap-2 rounded-xl bg-red-50 text-red-700 text-sm p-3" role="alert" data-testid={testId}>
    <FiAlertCircle className="mt-0.5 shrink-0" /> {children}
  </p>
) : null);

export const PrimaryButton = ({ busy, busyText, children, ...props }) => (
  <button
    type="submit"
    className="w-full rounded-xl bg-primary-700 text-white py-2.5 font-semibold hover:bg-primary-800 disabled:opacity-50"
    {...props}
  >
    {busy ? busyText : children}
  </button>
);
