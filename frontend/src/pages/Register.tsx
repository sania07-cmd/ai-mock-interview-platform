import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AuthResponse } from "../types";
import { getApiBaseUrl } from "../utils/api";
import { setAuth } from "../utils/auth";

const API_BASE_URL = getApiBaseUrl();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Register() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");

  const normalizedEmail = email.trim().toLowerCase();
  const isEmailValid = EMAIL_REGEX.test(normalizedEmail);
  const canSubmit = Boolean(name.trim() && password.trim() && isEmailValid && !loading);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!isEmailValid) {
      setEmailError("Enter a valid email address.");
      return;
    }

    setLoading(true);
    setError("");
    setEmailError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email: normalizedEmail, password }),
      });

      const data = (await response.json()) as Partial<AuthResponse> & { error?: string };

      if (!response.ok) {
        if (data.error === "Invalid email format") {
          setEmailError(data.error);
        }
        throw new Error(data.error || `Register failed (${response.status})`);
      }

      setAuth(data.token || "", data.user!);
      navigate("/interview", { replace: true });
    } catch (registerError) {
      const message = registerError instanceof Error ? registerError.message : "Unexpected error";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10">
      <section className="mx-auto w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-3xl font-bold text-slate-900">Register</h1>
        <p className="mt-2 text-sm text-slate-600">Create your account to start practicing interviews.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="name">Name</label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setEmailError("");
              }}
              className={`w-full rounded-lg border px-3 py-2 focus:border-slate-900 focus:outline-none ${
                emailError ? "border-red-400" : "border-slate-300"
              }`}
              required
            />
            {emailError && <p className="mt-2 text-sm text-red-600">{emailError}</p>}
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none"
              required
            />
          </div>

          {error && <p className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-lg bg-slate-900 px-5 py-3 font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-500"
          >
            {loading ? "Creating account..." : "Register"}
          </button>
        </form>

        <p className="mt-6 text-sm text-slate-600">
          Already have an account? <Link to="/login" className="font-medium text-slate-900 underline">Login</Link>
        </p>
      </section>
    </main>
  );
}

export default Register;
