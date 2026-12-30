import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import Avatar from '../components/Avatar';
import ConversationRow from '../components/ConversationRow';
import Icon from '../components/Icon';
import LoadingBanner from '../components/LoadingBanner';

export default function ChatsPage() {
  const {
    chatsError,
    chatsLoading = false,
    conversations,
    profile,
  } = useOutletContext();
  const [query, setQuery] = useState('');

  const filteredConversations = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations
      .filter((conversation) => (
        `${conversation.participant?.display_name || ''} ${conversation.job_title || ''}`.toLowerCase().includes(term)
      ))
      .sort((a, b) => new Date(b.last_message?.created_at || b.created_at) - new Date(a.last_message?.created_at || a.created_at));
  }, [conversations, query]);

  return (
    <main className="chats-page page-width">
      <header className="page-topbar">
        <Link to="/" className="brand brand--small" aria-label="PartTimeJobs home">
          <span className="brand-mark">p</span><span>parttime</span>
        </Link>
        <Link to="/account" className="profile-link" aria-label="Open account">
          <Avatar name={profile.display_name} size="small" />
        </Link>
      </header>

      <section className="chats-content">
        <div className="page-title-row">
          <div>
            <span className="eyebrow eyebrow--muted">Keep the conversation going</span>
            <h1>Your chats</h1>
          </div>
          <span className="quiet-count">{chatsLoading ? 'Loading…' : `${conversations.length} conversations`}</span>
        </div>
        {chatsError && <p className="auth-error" role="alert">{chatsError}</p>}
        <label className="search-field chats-search">
          <Icon name="search" />
          <input
            aria-label="Search conversations"
            placeholder="Search by person or job"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        {chatsLoading ? (
          <LoadingBanner>Loading conversations…</LoadingBanner>
        ) : filteredConversations.length > 0 ? (
          <div className="conversation-list">
            {filteredConversations.map((conversation) => (
              <ConversationRow key={conversation.id} conversation={conversation} />
            ))}
          </div>
        ) : !chatsError ? (
          <div className="empty-state empty-state--chats">
            <span className="empty-state__icon"><Icon name="message" size={24} /></span>
            <h3>{query ? 'No conversations found' : 'Your chats will show up here'}</h3>
            <p>{query ? 'Try a different name or job title.' : 'Once you connect with someone about a job, you can chat here.'}</p>
          </div>
        ) : null}
      </section>
    </main>
  );
}
