import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import Icon from '../components/Icon';
import { searchPublicUsers } from '../api/authService';

export default function PeoplePage() {
  const [name, setName] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const query = name.trim();

  useEffect(() => {
    let cancelled = false;
    if (query.length < 2) {
      setUsers([]);
      setLoading(false);
      setError('');
      return () => { cancelled = true; };
    }

    setLoading(true);
    setUsers([]);
    setError('');
    const timer = window.setTimeout(() => {
      searchPublicUsers(query)
        .then((response) => {
          if (!cancelled) setUsers(response.data.users);
        })
        .catch((requestError) => {
          if (!cancelled) setError(requestError.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <main className="focused-page">
      <FullPageHeader title="Find people" />
      <div className="focused-content people-page">
        <div className="people-page__heading">
          <span className="eyebrow eyebrow--muted">The PartTimeJobs community</span>
          <h1>Find people</h1>
          <p>Search by name to view public work profiles. Contact details and chat are not shown.</p>
        </div>

        <label className="search-field people-search">
          <Icon name="search" />
          <input
            aria-label="Search people by name"
            autoComplete="off"
            placeholder="Enter a name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>

        {query.length < 2 && <p className="people-page__hint">Enter at least 2 characters to search.</p>}
        {loading && <p className="people-page__hint" role="status">Searching people...</p>}
        {error && <div className="confirmation-banner" role="alert">{error}</div>}

        {!loading && !error && query.length >= 2 && users.length === 0 && (
          <div className="empty-state people-empty">
            <h2>No people found</h2>
            <p>Try a different name or spelling.</p>
          </div>
        )}

        {users.length > 0 && (
          <div className="people-results" aria-label="People search results">
            {users.map((user) => (
              <article className="people-result" key={user.id}>
                <Avatar name={user.display_name} size="large" />
                <div className="people-result__details">
                  <h2>{user.display_name}</h2>
                  <strong>{user.headline || 'PartTimeJobs member'}</strong>
                  <span>{user.location || 'Location not provided'}</span>
                  <p>{user.bio || 'No bio added.'}</p>
                  {user.skills?.length > 0 && (
                    <div className="skill-list">
                      {user.skills.slice(0, 8).map((skill) => (
                        <span className="skill-chip" key={skill}>{skill}</span>
                      ))}
                    </div>
                  )}
                </div>
                <Link className="button button--outline people-result__link" to={`/profiles/${encodeURIComponent(user.id)}`}>
                  View profile <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
