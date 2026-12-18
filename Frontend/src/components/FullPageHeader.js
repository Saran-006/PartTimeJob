import { Link, useNavigate } from 'react-router-dom';
import Icon from './Icon';

export default function FullPageHeader({ title, backTo = '/', label = 'Back' }) {
  const navigate = useNavigate();

  function goBack() {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate(backTo);
    }
  }

  return (
    <header className="focused-header">
      <button className="icon-button" type="button" onClick={goBack} aria-label={label}>
        <Icon name="arrow" />
      </button>
      <Link to="/" className="brand brand--small" aria-label="PartTimeJobs home">
        <span className="brand-mark">p</span>
        <span>parttime</span>
      </Link>
      {title && <span className="focused-header__title">{title}</span>}
    </header>
  );
}
