import { Link } from 'react-router-dom';
import Avatar from './Avatar';
import { formatTimestamp } from '../utils/formatters';

export default function ConversationRow({ conversation }) {
  return (
    <Link to={`/chats/${conversation.id}`} className="conversation-row">
      <Avatar name={conversation.participant.display_name} />
      <span className="conversation-row__body">
        <span className="conversation-row__top">
          <strong>{conversation.participant.display_name}</strong>
          <time>{formatTimestamp(conversation.last_message.created_at)}</time>
        </span>
        <span className="conversation-row__job">{conversation.job_title}</span>
        <span className="conversation-row__preview">{conversation.last_message.text}</span>
      </span>
      {conversation.unread_count > 0 && <span className="unread-count">{conversation.unread_count}</span>}
    </Link>
  );
}
