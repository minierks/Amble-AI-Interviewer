import { useEffect, useState } from "react";
import ProfessionBadge from "../components/ui/ProfessionBadge";
import { useParams, useNavigate, Link } from "react-router-dom";
import { FiBriefcase, FiClock, FiVideo, FiAlertTriangle, FiUser, FiLogIn, FiUserPlus } from "react-icons/fi";
import toast from "react-hot-toast";
import Button from "../components/ui/Button";
import StatusBadge from "../components/ui/StatusBadge";
import Loader from "../components/ui/Loader";
import { joinInterviewByToken, claimInterview, getInterviewById } from "../services/interview.service";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../constants/routes";
import { acquireLocalMedia, savePreparedMedia } from "../lib/localMedia";
import { matchesMaskedEmail } from "../lib/validation";

const JoinInterview = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, needsVerification, loading: authLoading, logout } = useAuth();
  const [interview, setInterview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [joining, setJoining] = useState(false);
  const [mediaError, setMediaError] = useState(null);
  const tokenLooksTruncated = token?.length !== 36;
  // Interviewer opened a join link: is it their own interview? (null = still checking)
  const [ownsInterview, setOwnsInterview] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await joinInterviewByToken(token);
        if (cancelled) return;
        setInterview(data);
      } catch (error) {
        if (cancelled) return;
        if (error.response?.status === 404) {
          setNotFound(true);
        } else {
          setLoadError(
            error.response?.data?.message ||
            "Couldn't connect to the interview service. Check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Student: link the interview to this account, get camera + mic, enter the room.
  const handleJoin = async (e) => {
    e.preventDefault();
    setJoining(true);
    setMediaError(null);
    try {
      await claimInterview(token);
    } catch (error) {
      setMediaError(error.response?.data?.message || "Could not join this interview. Please try again.");
      setJoining(false);
      return;
    }
    try {
      const { stream, warning } = await acquireLocalMedia();
      savePreparedMedia(token, stream, warning);
      navigate(ROUTES.room(token));
    } catch (error) {
      setMediaError(error.message || "Please allow camera and microphone access to join.");
      setJoining(false);
    }
  };

  // Student opening the link of an interview that has already finished → show the report.
  const handleViewReport = async () => {
    setJoining(true);
    setMediaError(null);
    try {
      const claimed = await claimInterview(token);
      navigate(ROUTES.myReport(claimed.id));
    } catch (error) {
      setMediaError(error.response?.data?.message || "Could not open the report for this interview.");
      setJoining(false);
    }
  };

  useEffect(() => {
    if (!interview?.id || !user || user.role === "candidate" || user.email_verified === false) return;
    let cancelled = false;
    getInterviewById(interview.id)
      .then(() => !cancelled && setOwnsInterview(true))
      .catch(() => !cancelled && setOwnsInterview(false));
    return () => {
      cancelled = true;
    };
  }, [interview?.id, user]);

  const joinPath = ROUTES.join(token);
  const isStudent = user?.role === "candidate";
  const isFinished = interview?.status === "completed" || interview?.status === "cancelled";
  const invitedEmail = interview?.invited_email;
  // Signed in with a different email than the one the interviewer invited.
  const wrongAccount = isStudent && invitedEmail && !matchesMaskedEmail(user?.email, invitedEmail);

  if (loading || authLoading) return <Loader label="Looking up your interview" />;

  if (notFound || loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-lav-50 px-6 text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[color:var(--color-status-cancelled-bg)] text-[color:var(--color-status-cancelled)]">
          <FiAlertTriangle className="h-6 w-6" />
        </span>
        <h1 className="font-display text-xl font-semibold text-ink-900">
          {notFound ? "Link not found" : "Unable to open interview"}
        </h1>
        <p className="mt-1.5 max-w-sm text-sm text-ink-400">
          {notFound
            ? tokenLooksTruncated
              ? "This link appears incomplete. Ask the interviewer to open the interview details, create a new link, and send the complete URL."
              : "This interview link is invalid or the interview no longer exists. Ask the interviewer to create and share a new link."
            : loadError}
        </p>
        <Link to={ROUTES.HOME} className="mt-6">
          <Button variant="secondary">Go to homepage</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-lav-50 px-6 py-12">
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(circle at 15% 10%, rgba(163,140,242,0.22) 0%, transparent 45%), radial-gradient(circle at 85% 90%, rgba(110,89,232,0.18) 0%, transparent 45%)",
        }}
      />
      <div className="card-surface relative w-full max-w-md animate-rise-in p-7 sm:p-8">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lav-600 text-white">
            <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
              <circle cx="16" cy="13" r="5.5" fill="currentColor" />
              <path d="M6 27c0-6 4.5-9.5 10-9.5S26 21 26 27" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-display text-base font-semibold text-ink-900">Amble</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={interview.status} pulse />
          <ProfessionBadge profession={interview.profession} level={interview.experience_level} />
        </div>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink-900">
          You're invited to an interview
        </h1>

        <div className="mt-5 space-y-3 rounded-xl border border-ink-100 bg-lav-50 p-4">
          <div className="flex items-start gap-2.5 text-sm">
            <FiBriefcase className="mt-0.5 h-4 w-4 shrink-0 text-lav-600" />
            <span className="text-ink-700">{interview.job_description}</span>
          </div>
          <div className="flex items-start gap-2.5 text-sm">
            <FiClock className="mt-0.5 h-4 w-4 shrink-0 text-lav-600" />
            <span className="text-ink-700 capitalize">Interview is {interview.status}</span>
          </div>
        </div>

        {invitedEmail && (
          <p className="mt-4 text-sm text-ink-600">
            This invite is for <strong className="text-ink-900">{invitedEmail}</strong>.
          </p>
        )}

        {/* ── Not signed in: students need an account to join ── */}
        {!isAuthenticated && (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-ink-600">
              Sign in or create a student account <strong>with the invited email address</strong> to join.
              Your report will be saved to your dashboard.
            </p>
            <Link to={ROUTES.REGISTER} state={{ from: joinPath, role: "candidate" }} className="block">
              <Button icon={FiUserPlus} className="w-full">Create student account</Button>
            </Link>
            <Link to={ROUTES.LOGIN} state={{ from: joinPath }} className="block">
              <Button variant="secondary" icon={FiLogIn} className="w-full">I already have an account</Button>
            </Link>
          </div>
        )}

        {/* ── Signed in but the email isn't confirmed yet ── */}
        {isAuthenticated && needsVerification && (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-ink-600">Confirm your email address first, then come back to join.</p>
            <Link to={ROUTES.VERIFY_EMAIL} state={{ from: joinPath }} className="block">
              <Button className="w-full">Enter verification code</Button>
            </Link>
          </div>
        )}

        {/* ── Signed in as a student with a different email ── */}
        {isAuthenticated && !needsVerification && wrongAccount && (
          <div className="mt-6 space-y-3">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              You're signed in as <strong className="break-all">{user.email}</strong>, but this invite was sent to{" "}
              <strong>{invitedEmail}</strong>. Sign in with that email, or ask the interviewer to update it.
            </div>
            <Button
              variant="secondary"
              icon={FiLogIn}
              className="w-full"
              onClick={() => {
                logout();
                navigate(ROUTES.LOGIN, { state: { from: joinPath } });
              }}
            >
              Switch account
            </Button>
          </div>
        )}

        {/* ── Signed in as a student ── */}
        {isAuthenticated && !needsVerification && isStudent && !wrongAccount && (
          <>
            <div className="mt-6 flex items-center gap-3 rounded-xl border border-ink-100 bg-white p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lav-100 text-lav-700">
                <FiUser className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
                <p className="truncate text-xs text-ink-400">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={logout}
                className="text-xs font-medium text-ink-400 hover:text-ink-700"
              >
                Not you?
              </button>
            </div>
            {isFinished ? (
              interview.status === "completed" ? (
                <Button onClick={handleViewReport} isLoading={joining} className="mt-4 w-full">
                  View my report
                </Button>
              ) : (
                <Link to={ROUTES.DASHBOARD} className="mt-4 block">
                  <Button variant="secondary" className="w-full">This interview was cancelled — go to my dashboard</Button>
                </Link>
              )
            ) : (
              <form onSubmit={handleJoin} className="mt-4">
                <Button type="submit" icon={FiVideo} isLoading={joining} className="w-full">
                  {joining ? "Checking camera and microphone…" : "Allow camera & mic and join"}
                </Button>
              </form>
            )}
          </>
        )}

        {/* ── Signed in as an interviewer ── */}
        {isAuthenticated && !needsVerification && !isStudent && ownsInterview === true && (
          <div className="mt-6 space-y-3">
            <p className="text-sm text-ink-600">
              This is your interview. Send this link to your candidate, or open the room yourself.
            </p>
            <Link to={ROUTES.room(token)} className="block">
              <Button icon={FiVideo} className="w-full">Open interview room</Button>
            </Link>
          </div>
        )}
        {isAuthenticated && !needsVerification && !isStudent && ownsInterview === false && (
          <div className="mt-6 space-y-3">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              You're signed in with an <strong>interviewer</strong> account ({user.email}). Candidates join with a{" "}
              <strong>student</strong> account using the invited email{invitedEmail ? <> ({invitedEmail})</> : null}.
              If that email already belongs to your interviewer account, ask the interviewer to invite another email of yours.
            </div>
            <Button
              variant="secondary"
              icon={FiLogIn}
              className="w-full"
              onClick={() => {
                logout();
                navigate(ROUTES.REGISTER, { state: { from: joinPath, role: "candidate" } });
              }}
            >
              Sign out and use a student account
            </Button>
          </div>
        )}

        {mediaError && (
          <p role="alert" className="mt-3 text-center text-sm text-red-600">{mediaError}</p>
        )}
        {joining && (
          <p className="mt-3 text-center text-xs text-ink-500">
            Allow both camera and microphone when your browser asks. Your preview starts after you join.
          </p>
        )}
        <p className="mt-4 text-center text-xs text-ink-400">
          {interview.interviewer_name && <>Hosted by {interview.interviewer_name}. </>}
          Camera and microphone access is needed for the live interview. Mobile browsers require HTTPS.
        </p>
      </div>
    </div>
  );
};

export default JoinInterview;
