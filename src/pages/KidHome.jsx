// Kid home (step 6.5): own profile, NGO helpline, meets for their age band, their talk requests
// and chats — all read from Firestore under the 6.4 rules. Until a guardian consents the kid gets
// no data at all (the rules deny it); locked mode proper is step 7.4.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCalendar, FiMessageCircle, FiPhone, FiHelpCircle, FiLock, FiRefreshCw } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { getKidProfile, getNgo, listKidMeets, listKidTalkRequests, listKidChats, toDate } from '../services/ngoData';
import { Shell, Panel, Row, useLoad } from '../components/ui.jsx';
import { when, minutesSince } from '../services/format';
import ChatPreview from '../components/ChatPreview.jsx';
import { HELPLINES } from '../config/helplines';

const Helplines = () => (
  <p>{HELPLINES.map((h, i) => (
    <span key={h.number}>{i > 0 && ' · '}{h.name}: <a className="text-primary-700 font-semibold" href={`tel:${h.number}`}>{h.number}</a> ({h.note})</span>
  ))}</p>
);

const STATUS = { open: 'Waiting for a counsellor', claimed: 'A counsellor has picked this up', closed: 'Closed' };

// Locked mode (7.4): until a guardian consents the kid gets this screen and the helplines sheet
// (Help button) and nothing else — no Firestore reads (the rules would refuse them anyway).
const Locked = () => {
  const { refreshClaims } = useAuth();
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState('');
  const checkAgain = async () => {
    setChecking(true);
    setNote('');
    // a new ID token carries the consent claim once the server has set it (7.3)
    const now = await refreshClaims().catch(() => null);
    if (!now?.consented) setNote('Not yet. We’ll open everything as soon as your guardian says yes.');
    setChecking(false);
  };
  return (
    <Shell title="Almost there" subtitle="Your account opens once your parent or guardian says yes.">
      <section className="rounded-2xl bg-white border border-primary-100 p-5 shadow-sm md:col-span-2" data-testid="locked">
        <h2 className="flex items-center gap-2 font-semibold text-primary-900"><FiLock /> Waiting for your guardian</h2>
        <p className="text-sm text-gray-600 mt-2">We’ve asked your guardian to confirm. They will never see your chats.</p>
        <div className="text-sm text-gray-600 mt-2"><p>If you need help right now:</p><Helplines /></div>
        <button onClick={checkAgain} disabled={checking} data-testid="check-again"
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-primary-300 px-4 py-2 text-sm font-semibold text-primary-800 hover:bg-primary-50 disabled:opacity-50">
          <FiRefreshCw className={checking ? 'animate-spin' : ''} /> {checking ? 'Checking…' : 'Check again'}
        </button>
        {note && <p className="text-sm text-gray-500 mt-2" data-testid="check-note">{note}</p>}
      </section>
    </Shell>
  );
};

const Consented = () => {
  const { user, ngoId } = useAuth();
  const uid = user.uid;
  const profile = useLoad(() => getKidProfile(uid), [uid]);
  const ngo = useLoad(() => getNgo(ngoId), [ngoId]);
  const ageBand = profile.data?.ageBand;
  // meets need the age band from the profile: stay "Loading…" until it arrives (no false "no meets")
  const meets = useLoad(() => {
    if (profile.loading) return new Promise(() => {});
    return ageBand ? listKidMeets(ngoId, ageBand) : [];
  }, [ngoId, ageBand, profile.loading]);
  const requests = useLoad(() => listKidTalkRequests(ngoId, uid), [ngoId, uid]);
  const chats = useLoad(() => listKidChats(ngoId, uid), [ngoId, uid]);

  return (
    <Shell title={profile.data ? `Hi, ${profile.data.username}` : 'Hi'} subtitle={ngo.data ? `${ngo.data.name} · ages ${ageBand || '…'}` : undefined}>
      <Panel title="Your chats" icon={<FiMessageCircle />} state={chats} empty="No chats yet. When a counsellor picks up your request, your chat shows here." testId="kid-chats">
        {(rows) => <ul>{rows.map((c) => (
          <Row key={c.id} testId="kid-chat">
            <ChatPreview chat={c} me={uid} title={c.counsellorName ? `Chat with ${c.counsellorName}` : 'Chat with your counsellor'} />
            <Link to={`/kid/chats/${c.id}`} className="text-xs font-semibold text-primary-700" data-testid="open-chat">Open chat →</Link>
          </Row>
        ))}</ul>}
      </Panel>
      <Panel title="Your requests to talk" icon={<FiHelpCircle />} state={requests} empty="You haven’t asked to talk yet." testId="kid-requests">
        {(rows) => <ul>{rows.map((r) => <Row key={r.id} testId="kid-request"><p className="font-medium text-primary-900">{STATUS[r.status] || r.status}</p><p className="text-gray-500">Asked {when(toDate(r.createdAt))}{r.status === 'open' && minutesSince(toDate(r.createdAt)) !== null ? ` · ${minutesSince(toDate(r.createdAt))} min ago` : ''}</p></Row>)}</ul>}
      </Panel>
      <Panel title="Group meets for your age" icon={<FiCalendar />} state={meets} empty="No meets for your age group yet." testId="kid-meets">
        {(rows) => (
          <>
            <ul>{rows.map((m) => <Row key={m.id} testId="kid-meet"><p className="font-medium text-primary-900">{m.topic}</p><p className="text-gray-500">{when(toDate(m.startAt))} · {m.durationMin} min{m.hostName ? ` · with ${m.hostName}` : ''}</p></Row>)}</ul>
            <Link to="/kid/meets" className="mt-2 inline-block text-xs font-semibold text-primary-700" data-testid="all-meets">All meets →</Link>
          </>
        )}
      </Panel>
      <Panel title="Need help now?" icon={<FiPhone />} state={ngo} testId="kid-help">
        {(n) => (
          <div className="text-gray-600 space-y-1">
            {n?.helpline && <p>{n.name}: <a className="text-primary-700 font-semibold" href={`tel:${n.helpline}`}>{n.helpline}</a></p>}
            <Helplines />
          </div>
        )}
      </Panel>
    </Shell>
  );
};

const KidHome = () => {
  const { consented } = useAuth();
  return consented ? <Consented /> : <Locked />;
};

export default KidHome;
