import { Link } from "react-router-dom";
import { FiArrowRight, FiVideo, FiLayers, FiCpu, FiChrome } from "react-icons/fi";
import { ROUTES } from "../constants/routes";
import { useAuth } from "../context/AuthContext";

const features = [
  {
    icon: FiVideo,
    title: "Live interviews, transcribed",
    body: "Video interviews in the browser with a live, speaker-labelled transcript. Share one link; the candidate signs in and joins.",
  },
  {
    icon: FiLayers,
    title: "Scored for the profession",
    body: "SDE, Development, Data Analytics, AI, Finance, Product, HR or General — each with its own rubric, calibrated to the candidate's level.",
  },
  {
    icon: FiCpu,
    title: "Practise with an AI interviewer",
    body: "Students take spoken mock interviews. The AI asks follow-ups like a real interviewer and returns a report with what to improve.",
  },
  {
    icon: FiChrome,
    title: "Works on Meet and Zoom",
    body: "Interviewers use the Chrome extension to capture a Google Meet or Zoom call and get the same AI report, ready to share.",
  },
];

const PROFESSION_CHIPS = ["SDE", "Development", "Data Analytics", "AI Engineer", "Finance", "Product Management", "HR", "General"];

const Landing = () => {
  const { isAuthenticated, user } = useAuth();
  const isStudent = user?.role === "candidate";

  return (
    <div className="min-h-screen bg-lav-50">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Link to={ROUTES.HOME} className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lav-600 text-white">
            <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
              <circle cx="16" cy="13" r="5.5" fill="currentColor" />
              <path d="M6 27c0-6 4.5-9.5 10-9.5S26 21 26 27" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-display text-lg font-semibold text-ink-900">Amble</span>
        </Link>
        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <Link to={ROUTES.DASHBOARD}>
              <span className="rounded-xl bg-lav-600 px-4 py-2.5 text-sm font-medium text-white shadow-[0_8px_16px_-8px_rgba(110,89,232,0.7)] hover:bg-lav-700 transition-colors">
                Go to dashboard
              </span>
            </Link>
          ) : (
            <>
              <Link to={ROUTES.LOGIN} className="text-sm font-medium text-ink-600 hover:text-ink-900">
                Sign in
              </Link>
              <Link to={ROUTES.REGISTER}>
                <span className="rounded-xl bg-lav-600 px-4 py-2.5 text-sm font-medium text-white shadow-[0_8px_16px_-8px_rgba(110,89,232,0.7)] hover:bg-lav-700 transition-colors">
                  Get started
                </span>
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-24 pt-10 sm:pt-20">
        <div className="mx-auto max-w-2xl text-center animate-rise-in">
          <span className="inline-flex items-center gap-2 rounded-full bg-lav-100 px-3.5 py-1.5 text-xs font-semibold text-lav-700">
            <span className="h-1.5 w-1.5 rounded-full bg-lav-600" />
            AI interview reports for 8 profession tracks
          </span>
          <h1 className="mt-6 font-display text-4xl font-semibold leading-tight text-ink-900 sm:text-5xl">
            Run better interviews. Practise for the real one.
          </h1>
          <p className="mt-5 text-base text-ink-500 sm:text-lg">
            Interviewers get a live transcript and an evidence-based AI report for every
            candidate. Students practise spoken mock interviews for their field and learn
            exactly what to improve.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={isAuthenticated ? (isStudent ? ROUTES.PRACTICE_NEW : ROUTES.INTERVIEW_NEW) : ROUTES.REGISTER}
              state={isAuthenticated ? undefined : { role: "interviewer" }}
            >
              <span className="inline-flex items-center gap-2 rounded-xl bg-lav-600 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(110,89,232,0.7)] hover:bg-lav-700 transition-colors">
                {isAuthenticated && isStudent ? "Start a mock interview" : "I'm hiring — schedule an interview"}
                <FiArrowRight className="h-4 w-4" />
              </span>
            </Link>
            {!isAuthenticated && (
              <Link to={ROUTES.REGISTER} state={{ role: "candidate", from: ROUTES.PRACTICE_NEW }}>
                <span className="inline-flex items-center gap-2 rounded-xl border border-ink-100 bg-white px-6 py-3 text-sm font-semibold text-ink-700 hover:border-lav-300 transition-colors">
                  I'm a student — practise with AI
                </span>
              </Link>
            )}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-2" aria-label="Profession tracks">
            {PROFESSION_CHIPS.map((p) => (
              <span key={p} className="rounded-full border border-lav-200 bg-white px-3 py-1 text-xs font-medium text-ink-600">
                {p}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, body }, i) => (
            <div
              key={title}
              className="card-surface animate-rise-in p-6"
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-lav-100 text-lav-600">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-display text-base font-semibold text-ink-900">{title}</h3>
              <p className="mt-1.5 text-sm text-ink-400">{body}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
};

export default Landing;
