import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { isSessionValid } from '../api/authService';

export default function ProtectedRoute() {
  const location = useLocation();
  const parentContext = useOutletContext();
  if (!isSessionValid()) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet context={parentContext} />;
}
