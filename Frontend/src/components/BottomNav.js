import { NavLink, useNavigate } from 'react-router-dom';
import Icon from './Icon';

export default function BottomNav() {
  const navigate = useNavigate();

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <NavLink to="/" end className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}>
        <Icon name="grid" />
        <span>Jobs</span>
      </NavLink>
      <button className="bottom-nav__create" type="button" onClick={() => navigate('/jobs/create')} aria-label="Create a job">
        <Icon name="plus" size={23} />
      </button>
      <NavLink to="/chats" className={({ isActive }) => `bottom-nav__item${isActive ? ' is-active' : ''}`}>
        <Icon name="message" />
        <span>Chats</span>
      </NavLink>
    </nav>
  );
}
