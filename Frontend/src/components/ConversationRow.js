import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import { formatTimestamp } from '../utils/formatters';

export default function ConversationRow({ conversation }) {
  const participantName = conversation.participant?.display_name || 'Conversation';
  const lastMessage = conversation.last_message;
  return (
    <Link to={`/chats/${conversation.id}`} className="conversation-row">
      <Avatar name={participantName} />
      <span className="conversation-row__body">
        <span className="conversation-row__top">
          <strong>{participantName}</strong>
          {lastMessage?.created_at && <time>{formatTimestamp(lastMessage.created_at)}</time>}
        </span>
        <span className="conversation-row__job">{conversation.job_title || 'Job conversation'}</span>
        <span className="conversation-row__preview">{lastMessage?.text || 'No messages yet'}</span>
      </span>
      {conversation.unread_count > 0 && <span className="unread-count">{conversation.unread_count}</span>}
    </Link>
  );
}
