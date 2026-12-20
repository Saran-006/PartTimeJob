import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import { registerUser, saveSession } from '../api/authService';

export default function RegisterPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (form.password.length < 8) {
        throw new Error('Password must be at least 8 characters.');
      }
      const response = await registerUser(form);
      saveSession(response);
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link to="/" className="brand" aria-label="PartTimeJobs home">
          <span className="brand-mark">p</span>
          <span>parttime</span>
        </Link>
        <div className="auth-card__heading">
          <span className="eyebrow eyebrow--muted">Start something good</span>
          <h1>Create your account</h1>
          <p>Join the community and find useful work that fits your life.</p>
        </div>
        {error && <div className="auth-error"><Icon name="close" />{error}</div>}
        <form className="auth-form" onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="register-name">Full name</label>
            <input id="register-name" autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </div>
          <div className="form-field">
            <label htmlFor="register-email">Email address</label>
            <input id="register-email" type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </div>
          <div className="form-field">
            <label htmlFor="register-password">Password</label>
            <input id="register-password" type="password" autoComplete="new-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
          </div>
          <button className="button button--primary button--full" type="submit" disabled={loading}>
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Log in</Link></p>
      </section>
      <aside className="auth-visual" aria-hidden="true">
        <span className="auth-visual__asterisk">✳</span>
        <h2>Turn little ideas<br />into useful <em>work.</em></h2>
        <p>Post jobs or offer your skills. It is up to you.</p>
      </aside>
    </main>
  );
}
