// NGO admin home (step 6.5): staff, invite codes, meets, consent count and the audit log for the
// admin's own NGO. Read-only; invites, approvals, scheduling and impact numbers come in 9.5.
// Admins don't see kids' chats or profiles.
import { useState } from 'react';
import { FiUsers, FiKey, FiCalendar, FiCheckCircle, FiFileText, FiUserPlus } from 'react-icons/fi';
import { approveCounsellor, createStaffInvite } from '../services/api';
import { useAuth } from '../context/AuthContext.jsx';
import { getNgo, listNgoCounsellors, listNgoInviteCodes, listNgoMeets, listNgoConsents, listNgoAuditLog, toDate } from '../services/ngoData';
import { Shell, Panel, Row, useLoad } from '../components/ui.jsx';
import { when } from '../services/format';

const ROLE = { counsellor: 'Counsellor', safeguarding_lead: 'Safeguarding lead' };

// Same order of checks as the server (server/invites.js evaluateInvite).
const codeState = (c) => {
  const exp = toDate(c.expiresAt);
  if (!c.active) return 'turned off';
  if (exp && exp.getTime() <= Date.now()) return 'expired';
  if ((c.uses || 0) >= (c.maxUses || 0)) return 'used up';
  return exp ? `expires ${when(exp)}` : 'no expiry';
};

// Staff invite (7.5): a single-use code the admin passes to a new counsellor.
const InviteCounsellor = () => {
  const [state, setState] = useState({ busy: false, code: null, error: '' });
  const make = async () => {
    setState({ busy: true, code: null, error: '' });
    try {
      const { code } = await createStaffInvite();
      setState({ busy: false, code, error: '' });
    } catch (err) {
      setState({ busy: false, code: null, error: err.message });
    }
  };
  return (
    <div className="mt-3 border-t border-primary-50 pt-3">
      <button onClick={make} disabled={state.busy} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700 disabled:opacity-50" data-testid="invite-counsellor">
        <FiUserPlus /> {state.busy ? 'Making a code…' : 'Invite a counsellor'}
      </button>
      {state.code && <p className="mt-1 text-sm text-gray-600" data-testid="staff-invite-code">Give them this one-time code: <span className="font-mono font-bold text-primary-900">{state.code}</span> (valid 14 days). They join at “Staff sign in → Join as a counsellor”.</p>}
      {state.error && <p className="mt-1 text-sm text-red-600">{state.error}</p>}
    </div>
  );
};

const AdminHome = () => {
  const { ngoId } = useAuth();
  const ngo = useLoad(() => getNgo(ngoId), [ngoId]);
  const [staffVersion, setStaffVersion] = useState(0);
  const staff = useLoad(() => listNgoCounsellors(ngoId), [ngoId, staffVersion]);
  const audit = useLoad(() => listNgoAuditLog(ngoId), [ngoId, staffVersion]);
  const [approving, setApproving] = useState(null);
  const [approveError, setApproveError] = useState('');
  const approve = async (c) => {
    setApproving(c.id);
    setApproveError('');
    try {
      await approveCounsellor(c.id);
      setStaffVersion((v) => v + 1);
    } catch (err) {
      setApproveError(err.message);
    } finally {
      setApproving(null);
    }
  };
  const codes = useLoad(() => listNgoInviteCodes(ngoId), [ngoId]);
  const meets = useLoad(() => listNgoMeets(ngoId), [ngoId]);
  const consents = useLoad(() => listNgoConsents(ngoId), [ngoId]);
  const centreName = (id) => ngo.data?.centres?.find((c) => c.id === id)?.name || 'All centres';

  return (
    <Shell title={ngo.data?.name || 'Your NGO'} subtitle={ngo.data ? `${ngo.data.centres?.length || 0} centres` : undefined}>
      <Panel title="Counsellors" icon={<FiUsers />} state={staff} empty="No counsellors yet." testId="admin-staff">
        {(rows) => <ul>{rows.map((c) => (
          <Row key={c.id} testId="admin-staff-row">
            <p className="font-medium text-primary-900">{c.name} <span className="text-xs text-gray-400">{ROLE[c.role] || c.role}</span></p>
            <p className="text-gray-500">{c.approved ? 'Approved' : 'Pending approval'} · {c.onDuty ? 'On duty' : 'Off duty'}</p>
            {!c.approved && (
              <button onClick={() => approve(c)} disabled={approving === c.id} data-testid="approve-counsellor"
                className="mt-1 rounded-lg bg-primary-700 text-white px-3 py-1 text-xs font-semibold hover:bg-primary-800 disabled:opacity-50">
                {approving === c.id ? 'Approving…' : 'Approve'}
              </button>
            )}
          </Row>
        ))}</ul>}
      </Panel>
      <section className="rounded-2xl bg-white border border-primary-100 p-5 shadow-sm" data-testid="admin-add-staff">
        <h2 className="flex items-center gap-2 font-semibold text-primary-900">
          <span className="w-8 h-8 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center"><FiUserPlus /></span>
          Add counsellors
        </h2>
        <p className="mt-2 text-sm text-gray-500">New counsellors join with a one-time code and wait for your approval before they see any young people.</p>
        {approveError && <p className="mt-2 text-sm text-red-600" data-testid="approve-error">{approveError}</p>}
        <InviteCounsellor />
      </section>
      <Panel title="Invite codes" icon={<FiKey />} state={codes} empty="No invite codes." testId="admin-codes">
        {(rows) => <ul>{rows.map((c) => (
          <Row key={c.id} testId="admin-code">
            <p className="font-mono font-medium text-primary-900">{c.code} <span className="font-sans text-xs text-gray-400">{c.role === 'kid' ? 'kids' : 'staff'}</span></p>
            <p className="text-gray-500" data-testid="admin-code-state">{centreName(c.centreId)} · {c.uses}/{c.maxUses} used · {codeState(c)}</p>
          </Row>
        ))}</ul>}
      </Panel>
      <Panel title="Meets" icon={<FiCalendar />} state={meets} empty="No meets scheduled." testId="admin-meets">
        {(rows) => <ul>{rows.map((m) => (
          <Row key={m.id} testId="admin-meet">
            <p className="font-medium text-primary-900">{m.topic} <span className="text-xs text-gray-400">ages {m.ageBand}</span></p>
            <p className="text-gray-500">{when(toDate(m.startAt))} · up to {m.maxSize}{m.hostName ? ` · ${m.hostName}` : ''}</p>
          </Row>
        ))}</ul>}
      </Panel>
      <Panel title="Guardian consents" icon={<FiCheckCircle />} state={consents} empty="No consents yet." testId="admin-consents">
        {(rows) => <p className="text-3xl font-extrabold text-primary-900" data-testid="consent-count">{rows.length}</p>}
      </Panel>
      <Panel title="Audit log" icon={<FiFileText />} state={audit} empty="No entries yet." testId="admin-audit" wide>
        {(rows) => <ul>{rows.map((a) => (
          <Row key={a.id} testId="admin-audit-row">
            <p className="text-primary-900">{a.action.replace(/_/g, ' ')} · {a.targetType} <span className="text-gray-400">by {a.actorRole?.replace('_', ' ')}</span></p>
            <p className="text-gray-500">{when(toDate(a.at))}</p>
          </Row>
        ))}</ul>}
      </Panel>
    </Shell>
  );
};

export default AdminHome;
