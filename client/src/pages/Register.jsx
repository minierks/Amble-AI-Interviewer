import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FiUser, FiMail, FiLock, FiBriefcase, FiBookOpen } from "react-icons/fi";
import toast from "react-hot-toast";
import AuthLayout from "../layouts/AuthLayout";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../constants/routes";
import { schemas, fieldErrors, serverFieldErrors } from "../lib/validation";

const ROLE_OPTIONS = [
  {
    value: "interviewer",
    label: "Interviewer",
    hint: "Schedule interviews and score candidates",
    icon: FiBriefcase,
  },
  {
    value: "candidate",
    label: "Student",
    hint: "Join interviews and see your reports",
    icon: FiBookOpen,
  },
];

const Register = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  // Coming from an interview link → default to a student account.
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: location.state?.role === "candidate" ? "candidate" : "interviewer",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const validate = () => {
    const next = fieldErrors(schemas.register, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const user = await register({ ...form, name: form.name.trim(), email: form.email.trim() });
      if (user.email_verified === false) {
        toast.success("Account created. Check your email for the code.");
        navigate(ROUTES.VERIFY_EMAIL, { replace: true, state: { from } });
      } else {
        navigate(from || ROUTES.DASHBOARD, { replace: true });
      }
    } catch (err) {
      // e.g. "Did you mean you@gmail.com?" shown under the email field
      const fromServer = serverFieldErrors(err);
      if (Object.keys(fromServer).length) setErrors(fromServer);
      else toast.error(err.response?.data?.message || err.message || "Could not create account");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle={from ? "Create a free account to join your interview" : "Get started in under a minute"}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <fieldset>
          <legend className="mb-2 block text-sm font-medium text-ink-700">I am a…</legend>
          <div className="grid grid-cols-2 gap-3">
            {ROLE_OPTIONS.map(({ value, label, hint, icon: Icon }) => {
              const selected = form.role === value;
              return (
                <label
                  key={value}
                  className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                    selected
                      ? "border-lav-500 bg-lav-100/70 ring-2 ring-lav-500/30"
                      : "border-ink-100 bg-white hover:border-lav-300"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={value}
                    checked={selected}
                    onChange={handleChange}
                    className="sr-only"
                  />
                  <Icon className={`h-5 w-5 ${selected ? "text-lav-700" : "text-ink-400"}`} />
                  <p className="mt-2 text-sm font-semibold text-ink-900">{label}</p>
                  <p className="mt-0.5 text-xs leading-snug text-ink-400">{hint}</p>
                </label>
              );
            })}
          </div>
        </fieldset>
        <Input
          label="Full name"
          name="name"
          icon={FiUser}
          placeholder="Your full name"
          value={form.name}
          onChange={handleChange}
          error={errors.name}
          autoComplete="name"
        />
        <Input
          label="Email address"
          name="email"
          type="email"
          icon={FiMail}
          placeholder={form.role === "candidate" ? "you@college.edu" : "you@company.com"}
          value={form.email}
          onChange={handleChange}
          error={errors.email}
          autoComplete="email"
        />
        <Input
          label="Password"
          name="password"
          type="password"
          icon={FiLock}
          placeholder="At least 6 characters"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
          autoComplete="new-password"
        />
        <Button type="submit" className="w-full" isLoading={submitting}>
          Create {form.role === "candidate" ? "student" : "interviewer"} account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-400">
        Already have an account?{" "}
        <Link to={ROUTES.LOGIN} state={location.state} className="font-semibold text-lav-600 hover:text-lav-700">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
};

export default Register;
