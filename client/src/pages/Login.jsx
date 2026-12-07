import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FiMail, FiLock } from "react-icons/fi";
import toast from "react-hot-toast";
import AuthLayout from "../layouts/AuthLayout";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { ROUTES } from "../constants/routes";
import { schemas, fieldErrors, serverFieldErrors } from "../lib/validation";

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const validate = () => {
    const next = fieldErrors(schemas.login, form);
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const user = await login({ ...form, email: form.email.trim() });
      const redirectTo = location.state?.from || ROUTES.DASHBOARD;
      if (user.email_verified === false) {
        toast("Please confirm your email to continue.");
        navigate(ROUTES.VERIFY_EMAIL, { replace: true, state: { from: location.state?.from } });
      } else {
        toast.success("Welcome back!");
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      const fromServer = serverFieldErrors(err);
      if (Object.keys(fromServer).length) setErrors(fromServer);
      else toast.error(err.response?.data?.message || err.message || "Could not sign in");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle={location.state?.from ? "Sign in to join your interview" : "Sign in to your interviewer or student account"}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label="Email address"
          name="email"
          type="email"
          icon={FiMail}
          placeholder="you@company.com"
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
          placeholder="••••••••"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
          autoComplete="current-password"
        />
        <Button type="submit" className="w-full" isLoading={submitting}>
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-400">
        New to Amble?{" "}
        <Link to={ROUTES.REGISTER} state={location.state} className="font-semibold text-lav-600 hover:text-lav-700">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
};

export default Login;
