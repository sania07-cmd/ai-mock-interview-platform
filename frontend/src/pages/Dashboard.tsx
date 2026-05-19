import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { InterviewRecord } from "../types";
import { getApiBaseUrl } from "../utils/api";
import { clearAuth, getToken } from "../utils/auth";
import { getCurrentUserId } from "../utils/userId";
import { useNavigate } from "react-router-dom";

const API_BASE_URL = getApiBaseUrl();

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function Dashboard() {
  const navigate = useNavigate();
  const userId = getCurrentUserId();
  const [history, setHistory] = useState<InterviewRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  useEffect(() => {
    const fetchHistory = async (): Promise<void> => {
      setLoading(true);
      setError("");

      try {
        const token = getToken();
        if (!token || !userId) {
          throw new Error("No active session found");
        }

        const response = await fetch(`${API_BASE_URL}/api/interviews/history/${userId}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!response.ok) {
          throw new Error(`Failed to load history (${response.status})`);
        }

        const data = (await response.json()) as InterviewRecord[];
        setHistory(Array.isArray(data) ? data : []);
      } catch (fetchError) {
        const message = fetchError instanceof Error ? fetchError.message : "Unexpected error";
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    void fetchHistory();
  }, [userId]);

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      const matchesMode = modeFilter === "all" || item.mode === modeFilter;
      const matchesRole = roleFilter === "all" || item.role.toLowerCase() === roleFilter;
      return matchesMode && matchesRole;
    });
  }, [history, modeFilter, roleFilter]);

  const stats = useMemo(() => {
    const totalInterviews = filteredHistory.length;
    const scores = filteredHistory.map((item) => Number(item.score) || 0);
    const averageScore = totalInterviews ? scores.reduce((sum, score) => sum + score, 0) / totalInterviews : 0;
    const highestScore = totalInterviews ? Math.max(...scores) : 0;
    const latestInterviewMode = filteredHistory[0]?.mode || "-";

    return {
      totalInterviews,
      averageScore,
      highestScore,
      latestInterviewMode,
    };
  }, [filteredHistory]);

  const chartData = useMemo(() => {
    return [...filteredHistory]
      .slice()
      .reverse()
      .map((item) => ({
        label: formatDate(item.createdAt),
        score: Number(item.score) || 0,
      }));
  }, [filteredHistory]);

  const uniqueRoles = useMemo(() => {
    return Array.from(new Set(history.map((item) => item.role).filter(Boolean)));
  }, [history]);

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-8">
      <div className="mx-auto w-full max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-lg sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-slate-500">Interview Dashboard</p>
            <h1 className="text-3xl font-bold text-slate-900">Your Progress</h1>
            <p className="mt-1 text-slate-600">Track interview history, trends, and performance over time.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/interview')}
              className="rounded-lg bg-slate-900 px-5 py-3 font-medium text-white transition hover:bg-slate-700"
            >
              Back to Interview
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuth();
                navigate("/login", { replace: true });
              }}
              className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Logout
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total Interviews" value={stats.totalInterviews.toString()} tone="slate" />
          <StatCard label="Average Score" value={stats.averageScore ? `${stats.averageScore.toFixed(1)}/10` : "0/10"} tone="emerald" />
          <StatCard label="Highest Score" value={`${stats.highestScore}/10`} tone="amber" />
          <StatCard label="Latest Mode" value={stats.latestInterviewMode} tone="indigo" />
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.8fr_1fr]">
          <section className="rounded-2xl bg-white p-6 shadow-lg">
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Score Over Time</h2>
                <p className="text-sm text-slate-500">Newest interviews appear on the right.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <select
                  value={modeFilter}
                  onChange={(event) => setModeFilter(event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="all">All Modes</option>
                  <option value="technical">Technical</option>
                  <option value="behavioral">Behavioral</option>
                </select>
                <select
                  value={roleFilter}
                  onChange={(event) => setRoleFilter(event.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="all">All Roles</option>
                  {uniqueRoles.map((role) => (
                    <option key={role} value={role.toLowerCase()}>
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="flex h-80 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
                Loading dashboard...
              </div>
            ) : error ? (
              <div className="rounded-xl bg-red-50 p-4 text-red-700">{error}</div>
            ) : filteredHistory.length === 0 ? (
              <div className="flex h-80 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-500">
                No interview history yet. Complete an interview to see your progress here.
              </div>
            ) : (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
                    <YAxis domain={[0, 10]} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#0f172a" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white p-6 shadow-lg">
            <h2 className="text-xl font-semibold text-slate-900">Interview History</h2>
            <p className="mt-1 text-sm text-slate-500">Latest interviews are shown first.</p>

            <div className="mt-4 space-y-4">
              {loading ? null : filteredHistory.length === 0 ? null : filteredHistory.map((item) => (
                <article key={item._id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-500">{item.role}</p>
                      <h3 className="mt-1 text-base font-semibold text-slate-900">{item.question}</h3>
                    </div>
                    <div className="rounded-full bg-slate-900 px-3 py-1 text-sm font-semibold text-white">
                      {Number(item.score) || 0}/10
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-sm text-slate-600">
                    <span className="rounded-full bg-slate-100 px-3 py-1">{item.mode}</span>
                    <span className="rounded-full bg-slate-100 px-3 py-1">{item.difficulty || "-"}</span>
                    <span className="rounded-full bg-slate-100 px-3 py-1">{formatDate(item.createdAt)}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string; tone: "slate" | "emerald" | "amber" | "indigo" }) {
  const toneClasses = {
    slate: "bg-slate-900 text-white",
    emerald: "bg-emerald-50 text-emerald-900",
    amber: "bg-amber-50 text-amber-900",
    indigo: "bg-indigo-50 text-indigo-900",
  }[tone];

  return (
    <div className={`rounded-2xl p-5 shadow-lg ${toneClasses}`}>
      <p className="text-sm font-medium opacity-80">{label}</p>
      <p className="mt-2 text-3xl font-bold">{value}</p>
    </div>
  );
}

export default Dashboard;
