import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { FiMail } from "react-icons/fi";
import toast from "react-hot-toast";
import AuthLayout from "../layouts/AuthLayout";
import Button from "../components/ui/Button";
import Loader from "../components/ui/Loader";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../constants/routes";

const RESEND_SECONDS = 60;

/** Step after sign-up: enter the 6-digit code that was emailed. */
const VerifyEmail = () => {
  const { user, loading, isAuthenticated, needsVerification, verifyEmail, resendCode, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const from = location.state?.from || params.get("from") || ROUTES.DASHBOARD;

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  // A code was just sent at sign-up / login, so start with the cooldown running.
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (loading) return <Loader label="Checking your session" />;
  if (!isAuthenticated) return <Navigate to={ROUTES.LOGIN} replace state={{ from }} />;
  if (!needsVerification) return <Navigate to={from} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from the email");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await verifyEmail(code);
      toast.success("Email verified, you're all set!");
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Could not verify the code. Try again.");
      setCode("");
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError("");
    try {
      const result = await resendCode();
      toast.success(result?.emailStatus === "sent" ? "A new code is on its way" : "New code created");
      setWait(result?.retryAfter || RESEND_SECONDS);
    } catch (err) {
      const retryAfter = err.response?.data?.retryAfter;
      if (retryAfter) setWait(retryAfter);
      setError(err.response?.data?.message || "Could not send a new code.");
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout title="Check your email" subtitle="One last step to confirm it's really you">
      <div className="mb-5 flex items-start gap-3 rounded-xl border border-ink-100 bg-lav-50 p-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-lav-100 text-lav-700">
          <FiMail className="h-4 w-4" />
        </span>
        <p className="text-sm text-ink-700">
          We sent a 6-digit code to <strong className="break-all text-ink-900">{user.email}</strong>. It expires in
          10 minutes. Can't find it? Check your spam folder.
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        <label htmlFor="code" className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink-700">Verification code</span>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            placeholder="••••••"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
              setError("");
            }}
            className={`w-full rounded-xl border bg-white px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] text-ink-900 placeholder:text-ink-200 focus:border-lav-400 focus:outline-none focus:ring-4 focus:ring-lav-100 ${
              error ? "border-[#D14D5B]" : "border-ink-100"
            }`}
          />
          {error && (
            <span role="alert" className="mt-1.5 block text-xs text-[#D14D5B]">
              {error}
            </span>
          )}
        </label>
        <Button type="submit" className="w-full" isLoading={submitting} disabled={code.length !== 6}>
          Verify email
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0 || resending}
          className="font-semibold text-lav-600 hover:text-lav-700 disabled:cursor-not-allowed disabled:text-ink-300"
        >
          {wait > 0 ? `Resend code in ${wait}s` : resending ? "Sending…" : "Resend code"}
        </button>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate(ROUTES.REGISTER, { replace: true, state: { from } });
          }}
          className="text-ink-400 hover:text-ink-700"
        >
          Wrong email? Start over
        </button>
      </div>
    </AuthLayout>
  );
};

export default VerifyEmail;
