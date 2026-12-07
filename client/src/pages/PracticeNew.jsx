import { useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { FiCpu, FiMic, FiVolume2, FiFileText, FiPlay } from "react-icons/fi";
import toast from "react-hot-toast";
import Topbar from "../components/layout/Topbar";
import Button from "../components/ui/Button";
import TextArea from "../components/ui/TextArea";
import ProfessionPicker from "../components/ui/ProfessionPicker";
import { startPractice } from "../services/practice.service";
import { ROUTES } from "../constants/routes";

const LENGTHS = [
  { count: 3, label: "Quick", hint: "~5 min" },
  { count: 5, label: "Standard", hint: "~10 min" },
  { count: 8, label: "Full", hint: "~20 min" },
];

const STEPS = [
  { icon: FiVolume2, text: "The AI interviewer asks a question out loud" },
  { icon: FiMic, text: "You answer by speaking — or type if you prefer" },
  { icon: FiCpu, text: "It follows up on your answer, like a real interviewer" },
  { icon: FiFileText, text: "You get a scored report for your profession" },
];

const PracticeNew = () => {
  const { onMenuClick } = useOutletContext();
  const navigate = useNavigate();
  const [track, setTrack] = useState({ profession: "sde", experienceLevel: "entry" });
  const [questionCount, setQuestionCount] = useState(5);
  const [jobDescription, setJobDescription] = useState("");
  const [starting, setStarting] = useState(false);

  const handleStart = async () => {
    setStarting(true);
    try {
      const { session, turn } = await startPractice({ ...track, questionCount, jobDescription });
      navigate(ROUTES.practiceSession(session.id), { state: { firstTurn: turn } });
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not start the practice interview");
      setStarting(false);
    }
  };

  return (
    <div>
      <Topbar
        onMenuClick={onMenuClick}
        title="Practice with AI"
        subtitle="A spoken mock interview for your target profession, with a scored report at the end"
      />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-8 sm:py-8 lg:grid-cols-[1fr_300px]">
        <div className="card-surface space-y-6 p-6">
          <ProfessionPicker value={track} onChange={setTrack} />

          <fieldset>
            <legend className="mb-2 block text-sm font-medium text-ink-700">Interview length</legend>
            <div className="grid grid-cols-3 gap-2">
              {LENGTHS.map((l) => {
                const active = questionCount === l.count;
                return (
                  <button
                    type="button"
                    key={l.count}
                    onClick={() => setQuestionCount(l.count)}
                    aria-pressed={active}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      active ? "border-lav-500 bg-lav-100/70 ring-2 ring-lav-500/25" : "border-ink-100 bg-white hover:border-lav-300"
                    }`}
                  >
                    <p className="text-sm font-semibold text-ink-900">{l.label}</p>
                    <p className="text-xs text-ink-400">
                      {l.count} questions · {l.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <TextArea
            label="Target role or job description (optional)"
            name="jobDescription"
            rows={3}
            placeholder="e.g. Frontend intern at a fintech startup — React, TypeScript"
            value={jobDescription}
            onChange={(e) => setJobDescription(e.target.value)}
          />

          <Button icon={FiPlay} className="w-full" size="lg" isLoading={starting} onClick={handleStart}>
            {starting ? "Your interviewer is getting ready…" : "Start mock interview"}
          </Button>
        </div>

        <aside className="card-surface h-fit p-6">
          <h2 className="font-display text-base font-semibold text-ink-900">How it works</h2>
          <ol className="mt-4 space-y-4">
            {STEPS.map(({ icon: Icon, text }, i) => (
              <li key={text} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lav-100 text-lav-700">
                  <Icon className="h-4 w-4" />
                </span>
                <p className="pt-1 text-sm text-ink-600">
                  <span className="font-semibold text-ink-800">{i + 1}.</span> {text}
                </p>
              </li>
            ))}
          </ol>
          <p className="mt-5 rounded-lg bg-lav-50 p-3 text-xs text-ink-500">
            Use headphones and a quiet room for the best transcription. Chrome or Edge recommended.
          </p>
        </aside>
      </div>
    </div>
  );
};

export default PracticeNew;
