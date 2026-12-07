import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./routes/ProtectedRoute";
import DashboardLayout from "./layouts/DashboardLayout";
import { ROUTES } from "./constants/routes";

import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import Dashboard from "./pages/Dashboard";
import Interviews from "./pages/Interviews";
import InterviewNew from "./pages/InterviewNew";
import InterviewDetail from "./pages/InterviewDetail";
import Transcript from "./pages/Transcript";
import CandidateReport from "./pages/CandidateReport";
import InterviewerReport from "./pages/InterviewerReport";
import InterviewAnalytics from "./pages/InterviewAnalytics";
import InterviewEndDashboard from "./pages/InterviewEndDashboard";
import CandidateReportSimple from "./pages/CandidateReportSimple";
import InterviewerReportSimple from "./pages/InterviewerReportSimple";
import MyReport from "./pages/MyReport";
import SharedReport from "./pages/SharedReport";
import PracticeNew from "./pages/PracticeNew";
import PracticeSession from "./pages/PracticeSession";
import JoinInterview from "./pages/JoinInterview";
import InterviewRoom from "./pages/InterviewRoom";
import NotFound from "./pages/NotFound";

// Login/register pages. Once signed in, return to where the user came from
// (e.g. an interview join link) instead of always going to the dashboard.
const GuestOnlyRoute = ({ children }) => {
  const { isAuthenticated, loading, needsVerification } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (needsVerification) return <Navigate to={ROUTES.VERIFY_EMAIL} replace state={{ from: location.state?.from }} />;
  if (isAuthenticated) return <Navigate to={location.state?.from || ROUTES.DASHBOARD} replace />;
  return children;
};

const interviewerOnly = (page) => <ProtectedRoute roles={["interviewer"]}>{page}</ProtectedRoute>;
const studentOnly = (page) => <ProtectedRoute roles={["candidate"]}>{page}</ProtectedRoute>;

const AppRoutes = () => (
  <Routes>
    <Route path={ROUTES.HOME} element={<Landing />} />
    <Route
      path={ROUTES.LOGIN}
      element={
        <GuestOnlyRoute>
          <Login />
        </GuestOnlyRoute>
      }
    />
    <Route
      path={ROUTES.REGISTER}
      element={
        <GuestOnlyRoute>
          <Register />
        </GuestOnlyRoute>
      }
    />

    {/* Enter the 6-digit code emailed at sign-up */}
    <Route path={ROUTES.VERIFY_EMAIL} element={<VerifyEmail />} />

    {/* Join link + live room (the pages send logged-out users to sign in) */}
    <Route path={ROUTES.JOIN} element={<JoinInterview />} />
    <Route path={ROUTES.ROOM} element={<InterviewRoom />} />
    {/* Public: report shared by an interviewer (no login) */}
    <Route path={ROUTES.SHARED_REPORT} element={<SharedReport />} />

    {/* ── Standalone pages — no sidebar layout ── */}
    {/* Student: report for one of their interviews */}
    <Route path={ROUTES.MY_REPORT} element={studentOnly(<MyReport />)} />
    {/* Student: AI mock interview room */}
    <Route path={ROUTES.PRACTICE_SESSION} element={studentOnly(<PracticeSession />)} />
    {/* End-of-interview summary (interviewer, post-session) */}
    <Route path={ROUTES.INTERVIEW_END_DASHBOARD} element={interviewerOnly(<InterviewEndDashboard />)} />
    {/* Simple document-style report pages */}
    <Route path={ROUTES.CANDIDATE_REPORT_SIMPLE} element={interviewerOnly(<CandidateReportSimple />)} />
    <Route path={ROUTES.INTERVIEWER_REPORT_SIMPLE} element={interviewerOnly(<InterviewerReportSimple />)} />

    {/* Authenticated dashboard shell (both roles) */}
    <Route
      element={
        <ProtectedRoute>
          <DashboardLayout />
        </ProtectedRoute>
      }
    >
      {/* Role-aware pages */}
      <Route path={ROUTES.DASHBOARD} element={<Dashboard />} />
      <Route path={ROUTES.INTERVIEWS} element={<Interviews />} />
      {/* Student only */}
      <Route path={ROUTES.PRACTICE_NEW} element={studentOnly(<PracticeNew />)} />
      {/* Interviewer only */}
      <Route path={ROUTES.INTERVIEW_NEW} element={interviewerOnly(<InterviewNew />)} />
      <Route path={ROUTES.INTERVIEW_DETAIL} element={interviewerOnly(<InterviewDetail />)} />
      <Route path={ROUTES.TRANSCRIPT} element={interviewerOnly(<Transcript />)} />
      <Route path={ROUTES.CANDIDATE_REPORT} element={interviewerOnly(<CandidateReport />)} />
      <Route path={ROUTES.INTERVIEWER_REPORT} element={interviewerOnly(<InterviewerReport />)} />
      <Route path={ROUTES.ANALYTICS} element={interviewerOnly(<InterviewAnalytics />)} />
    </Route>

    <Route path={ROUTES.NOT_FOUND} element={<NotFound />} />
  </Routes>
);

const App = () => {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: "#2B2543",
              color: "#F6F4FF",
              borderRadius: "12px",
              fontSize: "13px",
              fontFamily: "Inter, sans-serif",
            },
            success: { iconTheme: { primary: "#8A6DEC", secondary: "#F6F4FF" } },
          }}
        />
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
