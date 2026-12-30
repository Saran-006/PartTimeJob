import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import LoadingBanner from '../components/LoadingBanner';

function notificationTarget(notification) {
  if (['NEW_APPLICATION', 'APPLICATION_WITHDRAWN'].includes(notification.event_type)) {
    return `/account/active/recruiting/${encodeURIComponent(notification.job_id)}`;
  }
  return `/jobs/${encodeURIComponent(notification.job_id)}`;
}

export default function NotificationsPage() {
  const {
    notifications = { items: [], unread_count: 0 },
    notificationsError = '',
    notificationsLoading = false,
    markAllNotificationsRead,
    markNotificationRead,
    refreshNotifications,
  } = useOutletContext() || {};
  const [actionError, setActionError] = useState('');
  const [markingAllRead, setMarkingAllRead] = useState(false);

  async function markRead(notificationId) {
    try {
      setActionError('');
      await markNotificationRead(notificationId);
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function markAllRead() {
    try {
      setActionError('');
      setMarkingAllRead(true);
      await markAllNotificationsRead();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setMarkingAllRead(false);
    }
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Notifications" backTo="/" />
      <div className="focused-content notifications-page">
        <div className="page-title-row">
          <div>
            <span className="eyebrow eyebrow--muted">Your activity</span>
            <h1>Notifications</h1>
          </div>
          {notifications.unread_count > 0 && (
            <div className="notification-actions">
              <span className="status-badge status-badge--blue">
                {notifications.unread_count} unread
              </span>
              <button
                className="notification-mark-all"
                type="button"
                onClick={markAllRead}
                disabled={markingAllRead || notificationsLoading}
              >
                {markingAllRead ? 'Marking as read…' : 'Mark all as read'}
              </button>
            </div>
          )}
        </div>

        {(notificationsError || actionError) && (
          <div className="notifications-error" role="alert">
            <span>{actionError || notificationsError}</span>
            {refreshNotifications && (
              <button type="button" onClick={refreshNotifications}>Try again</button>
            )}
          </div>
        )}

        {notificationsLoading ? (
          <LoadingBanner>Loading notifications…</LoadingBanner>
        ) : notifications.items.length > 0 ? (
          <div className="notification-list">
            {notifications.items.map((notification) => (
              <article
                className={`notification-card${notification.read_at ? '' : ' is-unread'}`}
                key={notification.id}
              >
                <Link className="notification-card__content" to={notificationTarget(notification)}>
                  <span className="notification-card__icon"><Icon name="bell" size={18} /></span>
                  <span className="notification-card__copy">
                    <strong>{notification.title}</strong>
                    <span>{notification.message}</span>
                    <time dateTime={notification.created_at}>
                      {new Date(notification.created_at).toLocaleString()}
                    </time>
                  </span>
                  <Icon name="chevron" size={17} />
                </Link>
                {!notification.read_at && (
                  <button
                    className="notification-card__read"
                    type="button"
                    onClick={() => markRead(notification.id)}
                  >
                    Mark as read
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : !notificationsError ? (
          <div className="empty-state notification-empty">
            <span className="notification-card__icon"><Icon name="bell" size={18} /></span>
            <h2>You’re all caught up</h2>
            <p>Application updates and new selections will show up here.</p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
