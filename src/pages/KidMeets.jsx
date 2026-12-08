// Kid: group meets for their age band (step 7.4 page, behind locked mode). RSVP and joining come
// in Phase 8 (8.3–8.4).
import { FiCalendar } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { getKidProfile, listKidMeets, toDate } from '../services/ngoData';
import { Shell, Panel, Row, useLoad } from '../components/ui.jsx';
import { when } from '../services/format';

const KidMeets = () => {
  const { user, ngoId } = useAuth();
  const meets = useLoad(async () => {
    const profile = await getKidProfile(user.uid);
    return profile?.ageBand ? listKidMeets(ngoId, profile.ageBand) : [];
  }, [user.uid, ngoId]);
  return (
    <Shell title="Group meets" subtitle="Meets for your age group. Joining opens soon." back="/kid">
      <Panel title="Coming up" icon={<FiCalendar />} state={meets} empty="No meets for your age group yet." testId="meets-page" wide>
        {(rows) => <ul>{rows.map((m) => (
          <Row key={m.id} testId="meets-page-row">
            <p className="font-medium text-primary-900">{m.topic}</p>
            <p className="text-gray-500">{when(toDate(m.startAt))} · {m.durationMin} min · {m.modes?.join(', ')}{m.hostName ? ` · with ${m.hostName}` : ''}</p>
          </Row>
        ))}</ul>}
      </Panel>
    </Shell>
  );
};

export default KidMeets;
