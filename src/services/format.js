// Display helpers for the NGO screens (step 6.5).
export const when = (d) => (d ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const minutesSince = (d) => (d ? Math.max(0, Math.round((Date.now() - d.getTime()) / 60000)) : null);

// Where each role lands after sign-in.
export const homeFor = (role, pendingRole = null) => ({
  kid: '/kid',
  counsellor: '/counsellor',
  safeguarding_lead: '/counsellor',
  ngo_admin: '/admin',
}[role] || (pendingRole ? '/counsellor' : '/'));
