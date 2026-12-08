// Counsellor / safeguarding-lead home (step 6.5): on-duty status, the NGO's talk queue, kids
// assigned to me, my chats, the NGO's meets and the raise-hands for meets I host. Read-only;
// claiming, chatting and duty toggling are wired in Phases 8–9.
import { FiInbox, FiUsers, FiMessageCircle, FiCalendar, FiPlayCircle } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import {
  getCounsellorProfile, getNgo, listTalkQueue, listCounsellorKids, listCounsellorChats, listNgoMeets, listRaiseHands, toDate,
} from '../services/ngoData';
import { Shell, Panel, Row, useLoad } from '../components/ui.jsx';
import { when, minutesSince } from '../services/format';
import ChatPreview from '../components/ChatPreview.jsx';

const CounsellorHome = () => {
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

export default CounsellorHome;
