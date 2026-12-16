import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { conversationDetails } from '../data/mockData';
import { formatMessageTime } from '../utils/formatters';

export default function ChatPage() {
  const { chatId } = useParams();
  const { conversations, messages, profile, setMessages } = useOutletContext();
  const [draft, setDraft] = useState('');
  const bottomRef = useRef(null);
  const conversation = conversations.find((item) => item.id === chatId);
  const chat = conversationDetails[chatId]?.chat;
  const chatMessages = messages[chatId]?.items || [];
  const isActive = chat?.status === 'ACTIVE';

  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length]);

  if (!conversation || !chat) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Conversation" backTo="/chats" />
        <section className="focused-content empty-state">
          <h1>We couldn't find this chat</h1>
          <p>It may have expired or the link may be out of date.</p>
          <Link className="button button--primary" to="/chats">Back to chats</Link>
        </section>
      </main>
    );
  }

  function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !isActive) return;

    const now = new Date();
    const message = {
      id: `local-${now.getTime()}`,
      chat_id: chatId,
      sender_id: profile.id,
      text,
      created_at: now.toISOString(),
    };
    setMessages((current) => ({
      ...current,
      [chatId]: {
        ...current[chatId],
        items: [...(current[chatId]?.items || []), message],
      },
    }));
    setDraft('');
  }

  function handleComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendMessage(event);
    }
  }

  return (
    <main className="chat-page">
      <FullPageHeader title="Your conversation" backTo="/chats" />
      <section className="chat-panel">
        <header className="chat-panel__header">
          <Avatar name={chat.other_participant.display_name} />
          <div className="chat-panel__person">
            <h1>{chat.other_participant.display_name}</h1>
            <Link to={`/jobs/${chat.job_id}`}>{conversation.job_title}</Link>
          </div>
          <StatusBadge tone={isActive ? 'green' : 'muted'}>{chat.status}</StatusBadge>
        </header>

        <div className="chat-status-note">
          <span className={`connection-dot${isActive ? '' : ' connection-dot--offline'}`} />
          {isActive ? 'Connected · demo conversation' : 'This conversation has expired'}
        </div>

        <div className="message-list" aria-live="polite">
          <div className="message-day">Today</div>
          {chatMessages.map((message) => (
            <div className={`message-row${message.sender_id === profile.id ? ' message-row--mine' : ''}`} key={message.id}>
              {message.sender_id !== profile.id && <Avatar name={chat.other_participant.display_name} size="tiny" />}
              <div className="message-bubble">
                <p>{message.text}</p>
                <time>{formatMessageTime(message.created_at)}</time>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {isActive ? (
          <form className="chat-composer" onSubmit={sendMessage}>
            <label className="sr-only" htmlFor="chat-message">Write a message</label>
            <textarea
              id="chat-message"
              rows="1"
              placeholder="Write a message..."
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleComposerKeyDown}
            />
            <span className="chat-composer__hint">Enter to send · Shift + Enter for a new line</span>
            <button type="submit" className="button button--primary" disabled={!draft.trim()} aria-label="Send message">
              <Icon name="send" size={18} /><span>Send</span>
            </button>
          </form>
        ) : (
          <div className="chat-expired-note">This chat is closed, so you can no longer send messages.</div>
        )}
        <p className="chat-demo-note">Messages are stored in this browser session only. Live chat is not connected.</p>
      </section>
    </main>
  );
}
