/* eslint-disable react/prop-types */
// Read-only view of a 1:1 chat's messages (step 6.5). Sending and live updates come in 8.2.
import { useState } from 'react';
import { listChatMessages, toDate } from '../services/ngoData';
import { useLoad } from './ui.jsx';
import { when } from '../services/format';

export const Messages = ({ chatId, me }) => {
  const state = useLoad(() => listChatMessages(chatId), [chatId]);
  if (state.loading) return <p className="text-gray-400 mt-2">Loading…</p>;
  if (state.error) return <p className="text-red-600 mt-2" data-testid="panel-error">Couldn’t load messages.</p>;
  return (
    <ul className="mt-2 space-y-1" data-testid="chat-messages">
      {state.data.map((m) => (
        <li key={m.id} className={`max-w-[85%] rounded-xl px-3 py-1.5 ${m.senderId === me ? 'ml-auto bg-primary-700 text-white' : 'bg-primary-50 text-primary-900'}`}>
          <p>{m.text}</p>
          <p className={`text-[10px] ${m.senderId === me ? 'text-primary-100' : 'text-gray-400'}`}>{when(toDate(m.createdAt))}</p>
        </li>
      ))}
    </ul>
  );
};

const ChatPreview = ({ chat, me, title }) => {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button className="w-full text-left" onClick={() => setOpen((o) => !o)} data-testid="chat-toggle">
        <p className="font-medium text-primary-900">{title}</p>
        <p className="text-gray-500 truncate">{chat.lastMessage || 'No messages yet'}</p>
      </button>
      {open && <Messages chatId={chat.id} me={me} />}
    </div>
  );
};

export default ChatPreview;
