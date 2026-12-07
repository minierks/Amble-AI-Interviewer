import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  FiMic, FiSquare, FiSend, FiRotateCcw, FiEdit3, FiVolume2, FiVolumeX,
  FiArrowLeft, FiFlag, FiCpu, FiLoader, FiAlertTriangle, FiCheckCircle,
} from "react-icons/fi";
import toast from "react-hot-toast";
import Loader from "../components/ui/Loader";
import Button from "../components/ui/Button";
import Modal from "../components/ui/Modal";
import ProfessionBadge from "../components/ui/ProfessionBadge";
import { useAnswerRecorder } from "../hooks/useAnswerRecorder";
import { canSpeak, speak, stopSpeaking } from "../lib/speech";
import {
  getPractice, transcribePracticeAnswer, submitPracticeAnswer, finishPractice,
} from "../services/practice.service";
import { ROUTES } from "../constants/routes";

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const MUTE_KEY = "aip_practice_muted";

/**
 * AI mock interview room.
 * phase: answering → (recording → transcribing → reviewing) → submitting → answering … → ended
 */
const PracticeSession = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [session, setSession] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [phase, setPhase] = useState("answering"); // answering | transcribing | reviewing | submitting | ended | finishing
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === "1");
  const [showEndModal, setShowEndModal] = useState(false);
  const recorder = useAnswerRecorder();
  const spokenIdRef = useRef(null);
  const historyEndRef = useRef(null);

  const messages = session?.messages ?? [];
  const lastAi = [...messages].reverse().find((m) => m.role === "interviewer");
  const answersGiven = messages.filter((m) => m.role === "candidate").length;
  const currentQuestionNo = Math.min(session?.mainAsked ?? 0, session?.questionCount ?? 0);

  // ── Load (or resume) the session ─────────────────────────────────────
  useEffect(() => {
    let alive = true;
    getPractice(id)
      .then((s) => {
        if (!alive) return;
        if (s.status === "completed") {
          navigate(ROUTES.myReport(id), { replace: true });
          return;
        }
        setSession(s);
        if (s.finished) setPhase("ended");
      })
      .catch((err) => alive && setLoadError(err.response?.data?.message || "Could not open this practice interview."));
    return () => {
      alive = false;
      stopSpeaking();
    };
  }, [id, navigate]);

  // ── Read each new AI turn aloud ──────────────────────────────────────
  const sayLatest = useCallback(
    (force = false) => {
      if (!lastAi || (!force && (muted || spokenIdRef.current === lastAi.id))) return;
      spokenIdRef.current = lastAi.id;
      speak(lastAi.text, { onStart: () => setAiSpeaking(true), onEnd: () => setAiSpeaking(false) });
    },
    [lastAi, muted]
  );
  useEffect(() => {
    sayLatest();
  }, [sayLatest]);

  useEffect(() => {
    historyEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (recorder.error) toast.error(recorder.error);
  }, [recorder.error]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    if (next) {
      stopSpeaking();
      setAiSpeaking(false);
    }
  };

  // ── Answer flow ──────────────────────────────────────────────────────
  const startRecording = async () => {
    stopSpeaking();
    setAiSpeaking(false);
    const ok = await recorder.start();
    if (!ok) setTyping(true);
  };

  const stopRecording = async () => {
    const blob = await recorder.stop();
    if (!blob || blob.size < 1000) {
      toast.error("That recording was too short. Try again.");
      return;
    }
    setPhase("transcribing");
    try {
      const text = await transcribePracticeAnswer(id, blob);
      if (!text) toast("We couldn't hear any words — record again or type your answer.", { icon: "🎙️" });
      setDraft((prev) => (prev ? `${prev} ${text}` : text).trim());
      setPhase("reviewing");
    } catch (err) {
      toast.error(err.response?.data?.message || "Transcription failed. You can type your answer instead.");
      setTyping(true);
      setPhase("reviewing");
    }
  };

  const submit = async () => {
    if (!draft.trim()) {
      toast.error("Your answer is empty.");
      return;
    }
    stopSpeaking();
    setPhase("submitting");
    try {
      const { session: next, turn } = await submitPracticeAnswer(id, draft.trim());
      setSession(next);
      setDraft("");
      setTyping(false);
      setPhase(turn.action === "end" ? "ended" : "answering");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not send your answer. Try again.");
      setPhase("reviewing");
    }
  };

  const finish = async () => {
    setShowEndModal(false);
    stopSpeaking();
    setPhase("finishing");
    try {
      await finishPractice(id);
      navigate(ROUTES.myReport(id), { replace: true, state: { candidateName: null } });
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not finish the interview.");
      setPhase(session?.finished ? "ended" : "answering");
    }
  };

  // ── Render ───────────────────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ink-900 px-6 text-center">
        <FiAlertTriangle className="mb-3 h-8 w-8 text-amber-300" />
        <p className="text-sm text-white/70">{loadError}</p>
        <Link to={ROUTES.DASHBOARD} className="mt-5">
          <Button variant="secondary">Back to dashboard</Button>
        </Link>
      </div>
    );
  }
  if (!session) return <Loader label={location.state?.firstTurn ? "Starting your interview" : "Opening your interview"} />;

  const ended = phase === "ended" || phase === "finishing";
  const busy = phase === "transcribing" || phase === "submitting" || phase === "finishing";

  return (
    <div className="flex min-h-screen flex-col bg-ink-900 text-white">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(ROUTES.DASHBOARD)}
            className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            aria-label="Back to dashboard"
          >
            <FiArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="font-display text-sm font-semibold sm:text-base">AI Mock Interview</p>
            <ProfessionBadge profession={session.profession} level={session.experienceLevel} dark className="mt-0.5" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
            {ended ? "Finished" : `Question ${Math.max(1, currentQuestionNo)} of ${session.questionCount}`}
          </span>
          {canSpeak() && (
            <button
              onClick={toggleMute}
              className="rounded-lg p-2 text-white/60 hover:bg-white/10 hover:text-white"
              aria-label={muted ? "Turn interviewer voice on" : "Mute interviewer voice"}
              title={muted ? "Voice off" : "Voice on"}
            >
              {muted ? <FiVolumeX className="h-4 w-4" /> : <FiVolume2 className="h-4 w-4" />}
            </button>
          )}
          {!ended && (
            <Button
              size="sm"
              variant="danger"
              icon={FiFlag}
              disabled={answersGiven === 0 || busy || recorder.isRecording}
              onClick={() => setShowEndModal(true)}
              title={answersGiven === 0 ? "Answer at least one question first" : undefined}
            >
              End & get report
            </Button>
          )}
        </div>
      </header>

      {/* Progress bar */}
      <div className="h-1 bg-white/5">
        <div
          className="h-full bg-lav-500 transition-all duration-700"
          style={{ width: `${ended ? 100 : ((Math.max(0, currentQuestionNo - 1)) / session.questionCount) * 100}%` }}
        />
      </div>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[1fr_340px]">
        {/* Interviewer + answer */}
        <section className="flex flex-col gap-5">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <div className="flex items-center gap-3">
              <span
                className={`relative flex h-12 w-12 items-center justify-center rounded-2xl bg-lav-600 ${
                  aiSpeaking ? "ring-4 ring-lav-500/40" : ""
                }`}
              >
                <FiCpu className="h-6 w-6" />
                {aiSpeaking && <span className="absolute inset-0 animate-ping rounded-2xl bg-lav-500/30" />}
              </span>
              <div>
                <p className="text-sm font-semibold">AI Interviewer</p>
                <p className="text-xs text-white/50">
                  {phase === "submitting" ? "Thinking about your answer…" : aiSpeaking ? "Speaking…" : ended ? "Interview complete" : "Waiting for your answer"}
                </p>
              </div>
              {lastAi && canSpeak() && (
                <button
                  onClick={() => sayLatest(true)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/15"
                >
                  <FiVolume2 className="h-3.5 w-3.5" /> Repeat
                </button>
              )}
            </div>
            <p className="mt-5 font-display text-lg leading-relaxed text-white sm:text-xl" aria-live="polite">
              {phase === "submitting" ? (
                <span className="inline-flex items-center gap-2 text-white/50">
                  <FiLoader className="h-5 w-5 animate-spin" /> Preparing the next question…
                </span>
              ) : (
                lastAi?.text
              )}
            </p>
          </div>

          {/* Answer panel */}
          {!ended ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              {recorder.isRecording ? (
                <div className="flex flex-col items-center gap-4 py-2">
                  <div className="flex h-10 items-end gap-1" aria-hidden>
                    {Array.from({ length: 24 }).map((_, i) => (
                      <span
                        key={i}
                        className="w-1.5 rounded-full bg-red-400 transition-all duration-100"
                        style={{ height: `${8 + recorder.level * 32 * (0.4 + Math.abs(Math.sin(i * 1.7)) * 0.6)}px` }}
                      />
                    ))}
                  </div>
                  <p className="font-mono text-sm text-red-300">● Recording {fmt(recorder.seconds)}</p>
                  <Button icon={FiSquare} onClick={stopRecording} className="!bg-red-500 hover:!bg-red-600">
                    Stop & transcribe
                  </Button>
                </div>
              ) : phase === "transcribing" ? (
                <div className="flex flex-col items-center gap-3 py-6 text-white/60">
                  <FiLoader className="h-7 w-7 animate-spin text-lav-300" />
                  <p className="text-sm">Turning your speech into text…</p>
                </div>
              ) : phase === "reviewing" || typing ? (
                <div className="space-y-3">
                  <label htmlFor="answer" className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-white/50">
                    Your answer {phase === "reviewing" && !typing && <span className="normal-case font-normal">— check it, fix any mistakes, then send</span>}
                  </label>
                  <textarea
                    id="answer"
                    rows={5}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Type your answer here…"
                    className="w-full resize-y rounded-xl border border-white/10 bg-ink-800 px-4 py-3 text-sm leading-relaxed text-white placeholder:text-white/30 focus:border-lav-400 focus:outline-none focus:ring-4 focus:ring-lav-500/20"
                    disabled={phase === "submitting"}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button icon={FiSend} onClick={submit} isLoading={phase === "submitting"} disabled={!draft.trim()}>
                      Send answer
                    </Button>
                    <Button variant="dark" icon={draft ? FiRotateCcw : FiMic} onClick={startRecording} disabled={phase === "submitting"}>
                      {draft ? "Record more" : "Record instead"}
                    </Button>
                    {draft && (
                      <Button variant="ghost" className="!text-white/60 hover:!bg-white/10" onClick={() => setDraft("")} disabled={phase === "submitting"}>
                        Clear
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 py-3 text-center">
                  <button
                    onClick={startRecording}
                    disabled={busy}
                    className="flex h-20 w-20 items-center justify-center rounded-full bg-lav-600 shadow-[0_12px_30px_-10px_rgba(110,89,232,0.9)] transition-transform hover:scale-105 hover:bg-lav-500 disabled:opacity-50"
                    aria-label="Start recording your answer"
                  >
                    <FiMic className="h-8 w-8" />
                  </button>
                  <p className="text-sm text-white/70">Tap to answer out loud</p>
                  <button
                    onClick={() => setTyping(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/50 hover:text-white/80"
                  >
                    <FiEdit3 className="h-3.5 w-3.5" /> Type instead
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-6 text-center">
              <FiCheckCircle className="mx-auto h-8 w-8 text-emerald-300" />
              <p className="mt-3 font-display text-lg font-semibold">Interview complete</p>
              <p className="mt-1 text-sm text-white/60">Generate your report to see your scores and how to improve.</p>
              <Button className="mt-5" onClick={finish} isLoading={phase === "finishing"}>
                {phase === "finishing" ? "Preparing report…" : "Get my report"}
              </Button>
            </div>
          )}
        </section>

        {/* Conversation history */}
        <aside className="flex max-h-[70vh] flex-col rounded-2xl border border-white/10 bg-white/[0.02] lg:max-h-[calc(100vh-140px)]">
          <p className="border-b border-white/10 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white/50">
            Conversation
          </p>
          <div className="scrollbar-thin flex-1 space-y-3 overflow-y-auto p-4">
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "candidate" ? "justify-end" : "justify-start"}`}>
                <p
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed ${
                    m.role === "candidate"
                      ? "rounded-br-sm bg-lav-600 text-white"
                      : "rounded-bl-sm bg-white/[0.07] text-white/85"
                  }`}
                >
                  {m.text}
                </p>
              </div>
            ))}
            <div ref={historyEndRef} />
          </div>
        </aside>
      </main>

      <Modal isOpen={showEndModal} onClose={() => setShowEndModal(false)} title="End the interview now?">
        <p className="text-sm text-ink-600">
          You've answered {answersGiven} question{answersGiven === 1 ? "" : "s"}. Your report will be based on these answers only.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setShowEndModal(false)}>Keep going</Button>
          <Button variant="danger" onClick={finish}>End & get report</Button>
        </div>
      </Modal>
    </div>
  );
};

export default PracticeSession;
