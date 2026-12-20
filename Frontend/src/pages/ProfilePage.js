import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import FullPageHeader from '../components/FullPageHeader';
import RatingStars from '../components/RatingStars';
import { getPublicUser, isSessionValid } from '../api/authService';
import {
  getMyAssignments,
  getPublicUserRating,
  submitAssignmentRating,
} from '../api/marketService';

export default function ProfilePage() {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [rating, setRating] = useState({ average: 0, count: 0 });
  const [ratingLoaded, setRatingLoaded] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const [myAssignments, setMyAssignments] = useState([]);
  const [assignmentsLoaded, setAssignmentsLoaded] = useState(false);
  const [ratingDrafts, setRatingDrafts] = useState({});
  const [savingAssignmentId, setSavingAssignmentId] = useState('');

  useEffect(() => {
    let cancelled = false;
    setProfile(null);
    setError('');
    setRating({ average: 0, count: 0 });
    setRatingLoaded(false);
    setRatingError('');
    setMyAssignments([]);
    setAssignmentsLoaded(false);
    setRatingDrafts({});
    getPublicUser(userId)
      .then((response) => {
        if (!cancelled) setProfile(response.data.user);
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message);
      });
    getPublicUserRating(userId)
      .then((response) => {
        if (!cancelled) {
          setRating(response);
          setRatingLoaded(true);
          setRatingError('');
        }
      })
      .catch((requestError) => {
        if (!cancelled) {
          setRatingLoaded(true);
          setRatingError(requestError.message);
        }
      });
    if (isSessionValid()) {
      getMyAssignments()
        .then((response) => {
          if (!cancelled) {
            setMyAssignments(response.items);
            setRatingDrafts(Object.fromEntries(
              response.items.map((assignment) => [assignment.assignment_id, assignment.my_rating || 0]),
            ));
            setAssignmentsLoaded(true);
          }
        })
        .catch((requestError) => {
          if (!cancelled) {
            setRatingError(requestError.message);
            setAssignmentsLoaded(true);
          }
        });
    } else {
      setAssignmentsLoaded(true);
    }
    return () => { cancelled = true; };
  }, [userId]);

  const rateableAssignments = myAssignments.filter((assignment) => (
    assignment.status === 'COMPLETED'
      && assignment.other_user_id === userId
      && !assignment.has_been_reported
  ));

  async function saveRating(assignmentId) {
    setSavingAssignmentId(assignmentId);
    setRatingError('');
    try {
      await submitAssignmentRating(assignmentId, ratingDrafts[assignmentId]);
      const updatedRating = await getPublicUserRating(userId);
      setRating(updatedRating);
      setMyAssignments((current) => current.map((assignment) => (
        assignment.assignment_id === assignmentId
          ? { ...assignment, my_rating: ratingDrafts[assignmentId] }
          : assignment
      )));
    } catch (requestError) {
      setRatingError(requestError.message);
    } finally {
      setSavingAssignmentId('');
    }
  }

  if (error) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Public profile" />
        <section className="focused-content empty-state"><h1>Profile unavailable</h1><p>{error}</p></section>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="focused-page">
        <FullPageHeader title="Public profile" />
        <section className="focused-content empty-state"><p>Loading profile...</p></section>
      </main>
    );
  }

  return (
    <main className="focused-page">
      <FullPageHeader title="Public profile" />
      <div className="focused-content profile-view-page">
        <section className="profile-card">
          <div className="profile-card__main">
            <Avatar name={profile.display_name} size="large" />
            <div className="profile-card__identity">
              <span className="eyebrow eyebrow--muted">Applicant profile</span>
              <h2>{profile.display_name}</h2>
              <strong className="profile-card__headline">{profile.headline || 'PartTimeJobs member'}</strong>
              <section className="profile-rating-summary" aria-label="Profile rating">
                <RatingStars value={rating.average} />
                <strong>{ratingLoaded ? rating.average.toFixed(1) : '...'}</strong>
                <span>
                  {ratingLoaded
                    ? `${rating.count} ${rating.count === 1 ? 'rating' : 'ratings'}`
                    : 'Loading rating'}
                </span>
              </section>
              <div className="profile-card__details">
                <div><span className="profile-card__detail-label">About</span><p>{profile.bio || 'No bio added.'}</p></div>
                <div><span className="profile-card__detail-label">Education</span><p><strong>{profile.education || 'Not provided'}</strong><small>{profile.institution}</small></p></div>
                <div><span className="profile-card__detail-label">Experience</span><p>{profile.experience || 'Not provided'}</p></div>
                <div><span className="profile-card__detail-label">Location</span><p>{profile.location || 'Not provided'}</p></div>
              </div>
              <div><span className="profile-card__detail-label">Skills</span><div className="skill-list">{(profile.skills || []).map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div></div>
            </div>
          </div>
        </section>
        {ratingError && <div className="confirmation-banner" role="alert">{ratingError}</div>}
        {assignmentsLoaded && rateableAssignments.length > 0 && (
          <section className="profile-rating-panel">
            <div className="profile-rating-panel__heading">
              <span className="eyebrow eyebrow--muted">Completed work together</span>
              <h2>Rate your experience</h2>
              <p>Only completed assignments between you and {profile.display_name} can be rated.</p>
            </div>
            {rateableAssignments.map((assignment) => (
              <div className="profile-rating-row" key={assignment.assignment_id}>
                <div>
                  <strong>{assignment.title}</strong>
                  <span>{assignment.my_rating ? 'Update your rating' : 'Your rating'}</span>
                </div>
                <RatingStars
                  disabled={savingAssignmentId === assignment.assignment_id}
                  onChange={(value) => setRatingDrafts((current) => ({
                    ...current,
                    [assignment.assignment_id]: value,
                  }))}
                  value={ratingDrafts[assignment.assignment_id] || 0}
                />
                <button
                  className="button button--primary"
                  disabled={!ratingDrafts[assignment.assignment_id] || savingAssignmentId === assignment.assignment_id}
                  onClick={() => saveRating(assignment.assignment_id)}
                  type="button"
                >
                  {savingAssignmentId === assignment.assignment_id ? 'Saving...' : 'Save rating'}
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
