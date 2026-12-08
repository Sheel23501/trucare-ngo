// NGO admin home (step 6.5): staff, invite codes, meets, consent count and the audit log for the
// admin's own NGO. Read-only; invites, approvals, scheduling and impact numbers come in 9.5.
// Admins don't see kids' chats or profiles.
import { FiUsers, FiKey, FiCalendar, FiCheckCircle, FiFileText } from 'react-icons/fi';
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

const AdminHome = () => {
  const { ngoId } = useAuth();
  const ngo = useLoad(() => getNgo(ngoId), [ngoId]);
  const staff = useLoad(() => listNgoCounsellors(ngoId), [ngoId]);
  const codes = useLoad(() => listNgoInviteCodes(ngoId), [ngoId]);
  const meets = useLoad(() => listNgoMeets(ngoId), [ngoId]);
  const consents = useLoad(() => listNgoConsents(ngoId), [ngoId]);
  const audit = useLoad(() => listNgoAuditLog(ngoId), [ngoId]);
  const centreName = (id) => ngo.data?.centres?.find((c) => c.id === id)?.name || 'All centres';

  return (
    <Shell title={ngo.data?.name || 'Your NGO'} subtitle={ngo.data ? `${ngo.data.centres?.length || 0} centres` : undefined}>
      <Panel title="Counsellors" icon={<FiUsers />} state={staff} empty="No counsellors yet." testId="admin-staff">
        {(rows) => <ul>{rows.map((c) => (
          <Row key={c.id} testId="admin-staff-row">
            <p className="font-medium text-primary-900">{c.name} <span className="text-xs text-gray-400">{ROLE[c.role] || c.role}</span></p>
            <p className="text-gray-500">{c.approved ? 'Approved' : 'Pending approval'} · {c.onDuty ? 'On duty' : 'Off duty'}</p>
          </Row>
        ))}</ul>}
      </Panel>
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
