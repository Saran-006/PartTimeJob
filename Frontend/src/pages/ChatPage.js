import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import StatusBadge from '../components/StatusBadge';
import { getChat, getChatMessages, markChatRead } from '../api/chatService';
import { formatMessageTime } from '../utils/formatters';

function mergeMessages(existing, incoming) {
  const messagesById = new Map(existing.map((message) => [message.id, message]));
  incoming.forEach((message) => messagesById.set(message.id, message));
  return [...messagesById.values()].sort(
    (left, right) => new Date(left.created_at) - new Date(right.created_at),
  );
}

export default function ChatPage() {
  const { chatId } = useParams();
  const {
    chatConnected,
    chatsError,
    clearChatUnread,
    conversations,
    messages,
    profile,
    sendChatMessage,
    setMessages,
  } = useOutletContext();
  const [chat, setChat] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sendError, setSendError] = useState('');
  const [draft, setDraft] = useState('');
  const [now, setNow] = useState(Date.now());
  const bottomRef = useRef(null);
  const conversation = conversations.find((item) => item.id === chatId);
  const chatMessages = messages[chatId]?.items || [];
  const participant = chat?.participant;
  const expiryTime = chat?.expires_at ? Date.parse(chat.expires_at) : NaN;
  const remainingMs = Number.isFinite(expiryTime) ? Math.max(0, expiryTime - now) : 0;
  const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));
  const isActive = chat?.status === 'ACTIVE' && remainingMs > 0;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setSendError('');

    async function loadChat() {
      try {
        const [chatResponse, historyResponse] = await Promise.all([
          getChat(chatId),
          getChatMessages(chatId),
        ]);
        if (cancelled) return;

        const loadedMessages = historyResponse.items || [];
        setChat(chatResponse.chat);
        setMessages((current) => ({
          ...current,
          [chatId]: {
            items: mergeMessages(current[chatId]?.items || [], loadedMessages),
          },
        }));

        const latestMessage = loadedMessages[loadedMessages.length - 1];
        if (latestMessage) {
          try {
            await markChatRead(chatId, latestMessage.id);
            if (!cancelled) clearChatUnread(chatId);
          } catch (readError) {
            if (!cancelled) setSendError(readError.message);
          }
        }
      } catch (requestError) {
        if (!cancelled) setError(requestError.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadChat();
    return () => {
      cancelled = true;
    };
  }, [chatId, clearChatUnread, setMessages]);

  useEffect(() => {
    if (!chat?.expires_at) return undefined;

    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [chat?.expires_at]);

  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages.length]);

  function sendMessage(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !isActive) return;

    try {
      sendChatMessage(chatId, text);
      setDraft('');
      setSendError('');
    } catch (sendRequestError) {
      setSendError(sendRequestError.message);
    }
  }

  function handleComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  if (loading) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Conversation" backTo="/chats" />
        <section className="focused-content"><p>Loading conversation...</p></section>
      </main>
    );
  }

  if (!chat || error) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Conversation" backTo="/chats" />
        <section className="focused-content empty-state">
          <h1>We couldn't load this chat</h1>
          <p>{error || 'It may have expired or the link may be out of date.'}</p>
          <Link className="button button--primary" to="/chats">Back to chats</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="chat-page">
      <FullPageHeader title="Your conversation" backTo="/chats" />
      <section className="chat-panel">
        <header className="chat-panel__header">
          <Avatar name={participant?.display_name || 'Conversation'} />
          <div className="chat-panel__person">
            <h1>{participant?.display_name || 'Conversation'}</h1>
            <Link to={`/jobs/${chat.job_id}`}>{conversation?.job_title || chat.job_title || 'View job'}</Link>
          </div>
          <StatusBadge tone={isActive ? 'green' : 'muted'}>
            {isActive ? 'ACTIVE' : 'EXPIRED'}
          </StatusBadge>
        </header>

        <div className="chat-status-note">
          <span className={`connection-dot${chatConnected ? '' : ' connection-dot--offline'}`} />
          {isActive
            ? (chatConnected ? 'Connected · messages update in real time' : 'Reconnecting to chat...')
            : 'This conversation has expired'}
          {isActive && <span>Expires in {remainingHours}h</span>}
        </div>
        {(chatsError || sendError) && (
          <p className="auth-error" role="alert">{sendError || chatsError}</p>
        )}

        <div className="message-list" aria-live="polite">
          <div className="message-day">Conversation</div>
          {chatMessages.map((message) => (
            <div className={`message-row${message.sender_id === profile.id ? ' message-row--mine' : ''}`} key={message.id}>
              {message.sender_id !== profile.id && <Avatar name={participant?.display_name || 'Conversation'} size="tiny" />}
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
            <button type="submit" className="button button--primary" disabled={!draft.trim() || !chatConnected} aria-label="Send message">
              <Icon name="send" size={18} /><span>Send</span>
            </button>
          </form>
        ) : (
          <div className="chat-expired-note">This chat is closed, so you can no longer send messages.</div>
        )}
      </section>
    </main>
  );
}
