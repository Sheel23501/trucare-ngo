// Kid: one chat with their counsellor (step 7.4 page, behind locked mode). Read-only here;
// sending and live updates come in 8.2.
import { useParams } from 'react-router-dom';
import { FiMessageCircle } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { Shell } from '../components/ui.jsx';
import { Messages } from '../components/ChatPreview.jsx';

const KidChat = () => {
  const { chatId } = useParams();
  const { user } = useAuth();
  return (
    <Shell title="Your chat" back="/kid">
      <section className="rounded-2xl bg-white border border-primary-100 p-5 shadow-sm md:col-span-2" data-testid="chat-page">
        <h2 className="flex items-center gap-2 font-semibold text-primary-900"><FiMessageCircle /> Messages</h2>
        <Messages chatId={chatId} me={user.uid} />
      </section>
    </Shell>
  );
};

export default KidChat;
