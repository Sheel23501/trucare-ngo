// Counsellor / safeguarding-lead home (step 6.5): on-duty status, the NGO's talk queue, kids
// assigned to me, my chats, the NGO's meets and the raise-hands for meets I host. Read-only;
// claiming, chatting and duty toggling are wired in Phases 8–9.
import { useState } from 'react';
import { FiInbox, FiUsers, FiMessageCircle, FiCalendar, FiPlayCircle, FiClock, FiRefreshCw, FiKey } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getCounsellorProfile, getNgo, listTalkQueue, listCounsellorKids, listCounsellorChats, listNgoMeets, listRaiseHands, toDate,
} from '../services/ngoData';
import { Shell, Panel, Row, useLoad } from '../components/ui.jsx';
import { when, minutesSince } from '../services/format';
import ChatPreview from '../components/ChatPreview.jsx';
import { resetKidPin } from '../services/api';

// Unapproved counsellor (7.5): the dashboard is empty. Only their own profile is read; the rules
// refuse everything else until the NGO admin approves them.
const PendingDashboard = () => {
  const { user, refreshClaims } = useAuth();
  const me = useLoad(() => getCounsellorProfile(user.uid), [user.uid]);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  const checkAgain = async () => {
    setChecking(true);
    setNote('');
    const now = await refreshClaims().catch(() => null);
    if (!now?.role) setNote('Not approved yet.');
    setChecking(false);
  };
  const empty = { loading: false, error: null, data: [] };
  return (
    <Shell title={me.data ? `Hello, ${me.data.name}` : 'Hello'} subtitle="Waiting for approval">
      <section className="rounded-2xl bg-amber-50 border border-amber-200 p-5 md:col-span-2" data-testid="pending-approval">
        <h2 className="flex items-center gap-2 font-semibold text-amber-900"><FiClock /> Your account is waiting for approval</h2>
        <p className="text-sm text-amber-900 mt-1">Your NGO admin checks every new counsellor before they can see any young people, chats or meets.</p>
        <button onClick={checkAgain} disabled={checking} data-testid="pending-check"
          className="mt-3 inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 disabled:opacity-50">
          <FiRefreshCw className={checking ? 'animate-spin' : ''} /> {checking ? 'Checking…' : 'Check again'}
        </button>
        {note && <p className="text-sm text-amber-900 mt-2" data-testid="pending-note">{note}</p>}
      </section>
      <Panel title="Talk queue" icon={<FiInbox />} state={empty} empty="Available after approval." testId="queue">{() => null}</Panel>
      <Panel title="My kids" icon={<FiUsers />} state={empty} empty="Available after approval." testId="my-kids">{() => null}</Panel>
      <Panel title="My chats" icon={<FiMessageCircle />} state={empty} empty="Available after approval." testId="my-chats">{() => null}</Panel>
      <Panel title="Meets" icon={<FiCalendar />} state={empty} empty="Available after approval." testId="meets">{() => null}</Panel>
    </Shell>
  );
};

// Forgot PIN (7.5): the counsellor resets an assigned kid's PIN and tells them the temporary one
// in person; the kid must pick a new PIN when they next sign in.
const ResetPin = ({ kid }) => { // eslint-disable-line react/prop-types
  const [state, setState] = useState({ busy: false, pin: null, error: '' });
  const reset = async () => {
    if (!window.confirm(`Reset the PIN for ${kid.username}? Their old PIN will stop working.`)) return; // eslint-disable-line react/prop-types
    setState({ busy: true, pin: null, error: '' });
    try {
      const { tempPin } = await resetKidPin(kid.id); // eslint-disable-line react/prop-types
      setState({ busy: false, pin: tempPin, error: '' });
    } catch (err) {
      setState({ busy: false, pin: null, error: err.message });
    }
  };
  return (
    <div className="mt-1">
      {!state.pin && (
        <button onClick={reset} disabled={state.busy} className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700 disabled:opacity-50" data-testid="reset-pin">
          <FiKey /> {state.busy ? 'Resetting…' : 'Reset PIN'}
        </button>
      )}
      {state.pin && (
        <p className="text-xs text-primary-900 bg-primary-50 rounded-lg px-2 py-1 inline-block" data-testid="temp-pin">
          Temporary PIN: <span className="font-mono font-bold">{state.pin}</span> — tell them in person. They’ll choose a new one when they sign in.
        </p>
      )}
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}
    </div>
  );
};

const ApprovedHome = () => {
  const { user, ngoId } = useAuth();
  const uid = user.uid;
  const me = useLoad(() => getCounsellorProfile(uid), [uid]);
  const ngo = useLoad(() => getNgo(ngoId), [ngoId]);
  const queue = useLoad(() => listTalkQueue(ngoId), [ngoId]);
  const kids = useLoad(() => listCounsellorKids(ngoId, uid), [ngoId, uid]);
  const chats = useLoad(() => listCounsellorChats(ngoId, uid), [ngoId, uid]);
  const meets = useLoad(async () => {
    const all = await listNgoMeets(ngoId);
    // raise-hands are readable only by the host, so fetch them only for meets I host
    return Promise.all(all.map(async (m) => (m.hostId === uid ? { ...m, hands: await listRaiseHands(m.id) } : m)));
  }, [ngoId, uid]);
  const kidName = (id) => kids.data?.find((k) => k.id === id)?.username;
  const centreName = (id) => ngo.data?.centres?.find((c) => c.id === id)?.name || id;

  return (
    <Shell
      title={me.data ? `Hello, ${me.data.name}` : 'Hello'}
      subtitle={me.data ? `${ngo.data?.name || ''} · ${me.data.onDuty ? 'On duty' : 'Off duty'}` : undefined}
    >
      <Panel title="Talk queue" icon={<FiInbox />} state={queue} empty="No one is waiting." testId="queue">
        {(rows) => <ul>{rows.map((r) => (
          <Row key={r.id} testId="queue-item">
            <p className="font-medium text-primary-900">{kidName(r.kidId) || 'A young person'} · {centreName(r.centreId)}</p>
            <p className="text-gray-500">Waiting {minutesSince(toDate(r.createdAt)) ?? '?'} min{r.assignedCounsellorId === uid ? ' · your client' : ''}</p>
          </Row>
        ))}</ul>}
      </Panel>
      <Panel title="My kids" icon={<FiUsers />} state={kids} empty="No kids are assigned to you yet." testId="my-kids">
        {(rows) => <ul>{rows.map((k) => (
          <Row key={k.id} testId="my-kid">
            <p className="font-medium text-primary-900">{k.username}</p>
            <p className="text-gray-500">Ages {k.ageBand} · {centreName(k.centreId)}</p>
            <ResetPin kid={k} />
          </Row>
        ))}</ul>}
      </Panel>
      <Panel title="My chats" icon={<FiMessageCircle />} state={chats} empty="No chats yet." testId="my-chats">
        {(rows) => <ul>{rows.map((c) => <Row key={c.id} testId="my-chat"><ChatPreview chat={c} me={uid} title={kidName(c.kidId) || 'Chat'} /></Row>)}</ul>}
      </Panel>
      <Panel title="Meets" icon={<FiCalendar />} state={meets} empty="No meets scheduled." testId="meets">
        {(rows) => <ul>{rows.map((m) => (
          <Row key={m.id} testId="meet">
            <p className="font-medium text-primary-900">{m.topic} <span className="text-xs text-gray-400">ages {m.ageBand}</span></p>
            <p className="text-gray-500">{when(toDate(m.startAt))}{m.hostId === uid ? ' · you host' : m.hostName ? ` · ${m.hostName}` : ''}</p>
            {m.hands && (
              <p className="text-primary-700 flex items-center gap-1" data-testid="raise-hands">
                <FiPlayCircle /> {m.hands.filter((h) => !h.seenByHost).length} new raised hand{m.hands.filter((h) => !h.seenByHost).length === 1 ? '' : 's'}
              </p>
            )}
          </Row>
        ))}</ul>}
      </Panel>
    </Shell>
  );
};

const CounsellorHome = () => {
  const { role } = useAuth();
  return role ? <ApprovedHome /> : <PendingDashboard />;
};

export default CounsellorHome;
