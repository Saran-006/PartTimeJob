import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import JobCard from '../components/JobCard';
import LoadingBanner from '../components/LoadingBanner';

const modes = ['All jobs', 'Remote', 'On-site'];

export default function HomePage() {
  const {
    apiError,
    jobs,
    marketDataLoading = false,
    profile,
    searchTerm,
    setSearchTerm,
  } = useOutletContext();
  const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
  const [workMode, setWorkMode] = useState('All jobs');
  const navigate = useNavigate();
  const firstName = profile.display_name?.trim().split(/\s+/)[0] || 'there';

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchTerm.trim().toLowerCase()), 180);
    return () => window.clearTimeout(timer);
  }, [searchTerm]);

  const visibleJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (job.status !== 'OPEN') return false;
      const selectedMode = workMode === 'On-site' ? 'ON_SITE' : 'REMOTE';
      if (workMode !== 'All jobs' && job.work_mode !== selectedMode) return false;

      const searchableText = [
        job.title,
        job.description,
        job.description_preview,
        (job.skills || []).join(' '),
      ].join(' ').toLowerCase();

      return searchableText.includes(debouncedSearch);
    });
  }, [debouncedSearch, jobs, workMode]);

  return (
    <main className="home-page">
      {apiError && (
        <div className="confirmation-banner page-width">
          <Icon name="close" />
          Could not load MarketService: {apiError}
        </div>
      )}
      <header className="home-header">
        <Link to="/" className="brand" aria-label="PartTimeJobs home">
          <span className="brand-mark">p</span>
          <span>parttime</span>
        </Link>
        <label className="search-field home-header__search">
          <Icon name="search" />
          <input
            aria-label="Search jobs, skills or keywords"
            placeholder="Search jobs, skills or keywords"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
          <span className="search-shortcut">⌘ K</span>
        </label>
        <Link className="people-link" to="/people">People</Link>
        <Link to="/account" className="profile-link" aria-label="Open account">
          <Avatar name={profile.display_name} size="small" />
        </Link>
      </header>

      <div className="home-layout page-width">
        <section className="home-main">
          <div className="hero-panel">
            <div className="hero-panel__copy">
              <span className="eyebrow"><span className="eyebrow-dot" /> A little work can go a long way</span>
              <h1>Find work that<br />fits your <em>life.</em></h1>
              <p>Good people, useful work, and a little extra in your pocket. Start with what sounds right for you.</p>
              <button className="button button--light" type="button" onClick={() => document.getElementById('job-list')?.scrollIntoView({ behavior: 'smooth' })}>
                Explore open jobs <span aria-hidden="true">↓</span>
              </button>
            </div>
            <div className="hero-illustration" aria-hidden="true">
              <div className="hero-illustration__sun" />
              <div className="hero-illustration__note">
                <span>good things grow</span>
                <div className="hero-illustration__plant"><i /><i /><b /></div>
              </div>
              <span className="hero-illustration__spark hero-illustration__spark--one">✳</span>
              <span className="hero-illustration__spark hero-illustration__spark--two">✳</span>
            </div>
          </div>

          <div className="section-heading" id="job-list">
            <div>
              <span className="eyebrow eyebrow--muted">A good place to start</span>
              <h2>Open opportunities <span className="count-pill">{marketDataLoading ? '…' : visibleJobs.length}</span></h2>
            </div>
            <button className="text-button" type="button" onClick={() => setWorkMode('All jobs')}>
              See all <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className="filter-row" aria-label="Filter jobs by work mode">
            {modes.map((mode) => (
              <button
                className={`filter-chip${workMode === mode ? ' is-selected' : ''}`}
                key={mode}
                onClick={() => setWorkMode(mode)}
                type="button"
              >
                {mode}
              </button>
            ))}
          </div>

          {marketDataLoading ? (
            <LoadingBanner>Loading open opportunities…</LoadingBanner>
          ) : apiError ? null : visibleJobs.length > 0 ? (
            <div className="job-grid">
              {visibleJobs.map((job) => <JobCard key={job.id} job={job} />)}
            </div>
          ) : (
            <div className="empty-state">
              <span className="empty-state__icon"><Icon name="search" size={24} /></span>
              <h3>{debouncedSearch ? 'No jobs found just yet' : 'Nothing here right now'}</h3>
              <p>{debouncedSearch ? 'Try another word or clear your search to see more opportunities.' : 'Check back soon for new opportunities.'}</p>
              {debouncedSearch && (
                <button className="text-button" type="button" onClick={() => setSearchTerm('')}>Clear search</button>
              )}
            </div>
          )}
        </section>

        <aside className="home-sidebar">
          <div className="welcome-card">
            <div className="welcome-card__top">
              <Avatar name={profile.display_name} size="large" />
              <span className="welcome-card__hello">Good to have you here</span>
            </div>
            <h2>Hey, {firstName}!</h2>
            <p>Your next little opportunity might be just around the corner.</p>
            <Link to="/account" className="welcome-card__link">Your account <span aria-hidden="true">→</span></Link>
          </div>

          <div className="post-card">
            <span className="post-card__icon"><Icon name="plus" /></span>
            <div>
              <h3>Need a hand with something?</h3>
              <p>Find someone great to help out.</p>
            </div>
            <button className="button button--outline" type="button" onClick={() => navigate('/jobs/create')}>
              Post a job
            </button>
          </div>

          <div className="sidebar-note">
            <span className="sidebar-note__asterisk">✳</span>
            <p>Small jobs can make a <strong>big difference.</strong> Find something that works for you.</p>
          </div>
        </aside>
      </div>

      <footer className="site-footer page-width">
        <span>Made for good work and good people.</span>
        <div><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link><Link to="/support">Get in touch</Link></div>
      </footer>
    </main>
  );
}
