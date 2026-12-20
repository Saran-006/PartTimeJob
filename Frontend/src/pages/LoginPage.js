import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import { loginUser, saveSession } from '../api/authService';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await loginUser(form);
      saveSession(response);
      navigate(location.state?.from || '/', { replace: true });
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
          <span className="eyebrow eyebrow--muted">Welcome back</span>
          <h1>Log in to your account</h1>
          <p>Find good work, manage requests, and keep conversations moving.</p>
        </div>
        {error && <div className="auth-error"><Icon name="close" />{error}</div>}
        <form className="auth-form" onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </div>
          <div className="form-field">
            <label htmlFor="login-password">Password</label>
            <input id="login-password" type="password" autoComplete="current-password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required />
          </div>
          <button className="button button--primary button--full" type="submit" disabled={loading}>
            {loading ? 'Logging in...' : 'Log in'}
          </button>
        </form>
        <p className="auth-switch">New to PartTimeJobs? <Link to="/register">Create an account</Link></p>
      </section>
      <aside className="auth-visual" aria-hidden="true">
        <span className="auth-visual__asterisk">✳</span>
        <h2>Good work starts<br />with a good <em>hello.</em></h2>
        <p>Simple jobs. Good people. More possibilities.</p>
      </aside>
    </main>
  );
}
