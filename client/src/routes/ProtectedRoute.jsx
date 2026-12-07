import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Loader from "../components/ui/Loader";
import { ROUTES } from "../constants/routes";

/**
 * Requires a logged-in user. Pass `roles` to restrict a page to some account types,
 * e.g. <ProtectedRoute roles={["interviewer"]}>.
 * Users of another role are sent to their own dashboard.
 */
const ProtectedRoute = ({ children, roles }) => {
  const { isAuthenticated, loading, user, needsVerification } = useAuth();
  const location = useLocation();

  if (loading) return <Loader label="Checking your session" />;
  if (!isAuthenticated) {
    return <Navigate to={ROUTES.LOGIN} replace state={{ from: location.pathname }} />;
  }
  if (needsVerification) {
    return <Navigate to={ROUTES.VERIFY_EMAIL} replace state={{ from: location.pathname }} />;
  }
  if (roles && !roles.includes(user?.role)) {
    return <Navigate to={ROUTES.DASHBOARD} replace />;
  }

  return children;
};

export default ProtectedRoute;
