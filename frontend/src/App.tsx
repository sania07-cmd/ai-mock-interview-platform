import { useEffect, useRef, useState } from "react";
import type {
  BehavioralFeedbackResponse,
  Difficulty,
  FeedbackResponse,
  Mode,
  QuestionResponse,
  Role,
} from "./types";
import Timer from "./components/Timer";
import useSpeechRecognition from "./hooks/useSpeechRecognition";
import { getApiBaseUrl } from "./utils/api";
import { clearAuth, getToken } from "./utils/auth";
import { getCurrentUserId } from "./utils/userId";
import { useNavigate } from "react-router-dom";

const API_BASE_URL = getApiBaseUrl();

function App() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("technical");
  const [role, setRole] = useState<Role>("frontend");
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [started, setStarted] = useState<boolean>(false);
  const [userId] = useState<string>(() => getCurrentUserId());
  const [question, setQuestion] = useState<string>("");
  const [rawTranscript, setRawTranscript] = useState<string>("");
  const [cleanTranscriptValue, setCleanTranscriptValue] = useState<string>("");
  const [feedback, setFeedback] = useState<FeedbackResponse | null>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const isSubmittingRef = useRef<boolean>(false);
  const {
    isListening,
    rawTranscript: speechRawTranscript,
    cleanTranscript: speechCleanTranscript,
    voiceError,
    voiceSupported,
    startListening,
    stopListening,
    resetTranscript,
  } = useSpeechRecognition();

  const getDuration = (): number => {
    if (role === "hr") {
      return 60;
    }

    if (role === "frontend" || role === "backend") {
      return 120;
    }

    return 90;
  };

  const getAnswerForEvaluation = (): string => {
    const cleanedAnswer = cleanTranscriptValue.trim();

    if (cleanedAnswer) {
      return cleanedAnswer;
    }

    return rawTranscript.trim();
  };

  const isBehavioralFeedback = (value: FeedbackResponse | null): value is BehavioralFeedbackResponse => {
    return Boolean(value && "STAR" in value);
  };

  const createFallbackFeedback = (answerText: string): FeedbackResponse => ({
    score: answerText ? 1 : 0,
    strengths: [
      answerText
        ? "You provided an answer before time ran out."
        : "No answer was captured before the timer ended.",
    ],
    weaknesses: [
      "Use the full time to explain your answer more clearly.",
    ],
    idealAnswer: "A complete answer should include the main idea, one example, and a short conclusion.",
  });

  const clearAnswerState = (): void => {
    setRawTranscript("");
    setCleanTranscriptValue("");
    resetTranscript();
    stopListening();
    isSubmittingRef.current = false;
  };

  const fetchQuestion = async (): Promise<void> => {
    setLoading(true);
    setError("");
    setFeedback(null);
    clearAnswerState();

    try {
      const response = await fetch(`${API_BASE_URL}/start-interview`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        },
        body: JSON.stringify({ role, difficulty, userId, mode }),
      });

      if (!response.ok) {
        throw new Error(`Failed to start interview (${response.status})`);
      }

      const data: QuestionResponse = (await response.json()) as QuestionResponse;
      setQuestion(data.question);
      setStarted(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected error";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const startInterview = async (): Promise<void> => {
    await fetchQuestion();
  };

  const nextQuestion = async (): Promise<void> => {
    await fetchQuestion();
  };

  const submitAnswer = async (isAutoSubmit = false): Promise<void> => {
    if (feedback) {
      return;
    }

    if (isSubmittingRef.current) {
      return;
    }

    isSubmittingRef.current = true;
    stopListening();

    const answerForEvaluation = getAnswerForEvaluation();

    if (!answerForEvaluation) {
      if (isAutoSubmit) {
        setLoading(false);
        setError("");
        setFeedback(createFallbackFeedback(""));
        isSubmittingRef.current = false;
        return;
      }

      isSubmittingRef.current = false;
      setError("Please write an answer before submitting.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE_URL}/evaluate-answer`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        },
        body: JSON.stringify({ question, answer: answerForEvaluation, mode, role }),
      });

      if (!response.ok) {
        throw new Error(`Failed to evaluate answer (${response.status})`);
      }

      const data: FeedbackResponse = (await response.json()) as FeedbackResponse;
      setFeedback(data);

      void fetch(`${API_BASE_URL}/api/interviews/save-interview`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        },
        body: JSON.stringify({
          role,
          mode,
          difficulty,
          question,
          answer: answerForEvaluation,
          score: data.score,
          feedback: data,
        }),
      }).catch(() => {
        // History persistence should not block the interview flow.
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unexpected error";
      setError(message);
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const handleTimeUp = (): void => {
    if (feedback) {
      return;
    }

    stopListening();
    void submitAnswer(true);
  };

  const resetInterview = (): void => {
    stopListening();
    resetTranscript();
    setStarted(false);
    setQuestion("");
    setRawTranscript("");
    setCleanTranscriptValue("");
    setFeedback(null);
    setError("");
  };

  useEffect(() => {
    setRawTranscript(speechRawTranscript);
  }, [speechRawTranscript]);

  useEffect(() => {
    if (isListening) {
      setCleanTranscriptValue(speechCleanTranscript);
    }
  }, [isListening, speechCleanTranscript]);

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10">
      <section className="mx-auto w-full max-w-3xl rounded-2xl bg-white p-6 shadow-lg sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-center text-3xl font-bold text-slate-900 sm:text-left sm:text-4xl">
              AI Mock Interview Platform
            </h1>
            <p className="mt-2 text-center text-slate-600 sm:text-left">
              {mode === "behavioral"
                ? "Behavioral interview flow with STAR feedback"
                : "Role-based mock interview flow"}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 justify-center sm:justify-end">
            <button
              type="button"
              onClick={() => navigate("/dashboard")}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 transition hover:bg-slate-100"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuth();
                navigate("/login", { replace: true });
              }}
              className="rounded-lg bg-slate-900 px-4 py-2 font-medium text-white transition hover:bg-slate-700"
            >
              Logout
            </button>
          </div>
        </div>

        {!started && (
          <div className="mt-8 space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Interview Mode</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("technical")}
                  className={`rounded-lg border px-4 py-3 text-left font-medium transition ${
                    mode === "technical"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Technical Interview
                </button>
                <button
                  type="button"
                  onClick={() => setMode("behavioral")}
                  className={`rounded-lg border px-4 py-3 text-left font-medium transition ${
                    mode === "behavioral"
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Behavioral Interview
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="role" className="mb-2 block text-sm font-medium text-slate-700">
                Select Role
              </label>
              <select
                id="role"
                value={role}
                onChange={(event) => setRole(event.target.value as Role)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none"
              >
                <option value="frontend">Frontend</option>
                <option value="backend">Backend</option>
                <option value="hr">HR</option>
              </select>
            </div>

            <div>
              <label htmlFor="difficulty" className="mb-2 block text-sm font-medium text-slate-700">
                Select Difficulty
              </label>
              <select
                id="difficulty"
                value={difficulty}
                onChange={(event) => setDifficulty(event.target.value as Difficulty)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>

            <button
              type="button"
              onClick={startInterview}
              disabled={loading}
              className="w-full rounded-lg bg-slate-900 px-5 py-3 font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-500"
            >
              {loading ? "Starting..." : "Start Interview"}
            </button>
          </div>
        )}

        {started && question && !feedback && (
          <div className="mt-8 space-y-5">
            <Timer key={question} duration={getDuration()} onTimeUp={handleTimeUp} />

            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Question</p>
              <p className="mt-2 text-lg font-medium text-slate-800">{question}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => startListening(rawTranscript)}
                disabled={isListening || !voiceSupported || loading}
                className="rounded-lg bg-rose-600 px-4 py-2 font-medium text-white transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                🎤 Start Speaking
              </button>
              <button
                type="button"
                onClick={stopListening}
                disabled={!isListening}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                ⏹ Stop
              </button>
              {isListening && <span className="text-sm font-medium text-emerald-600">Listening...</span>}
            </div>

            {!voiceSupported && (
              <p className="text-sm text-amber-700">Voice input not supported</p>
            )}

            {voiceError && voiceSupported && (
              <p className="text-sm text-red-600">{voiceError}</p>
            )}

            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Cleaned transcript</p>
              <label htmlFor="answer" className="mb-2 block text-sm font-medium text-slate-700">
                Your Answer
              </label>
              <textarea
                id="answer"
                value={cleanTranscriptValue}
                onChange={(event) => setCleanTranscriptValue(event.target.value)}
                rows={7}
                placeholder="Write your answer here..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => void submitAnswer()}
                disabled={loading}
                className="rounded-lg bg-slate-900 px-5 py-3 font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-500"
              >
                {loading ? "Submitting..." : "Submit Answer"}
              </button>
              <button
                type="button"
                onClick={resetInterview}
                className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Back
              </button>
            </div>
          </div>
        )}

        {started && feedback && (
          <div className="mt-8 space-y-4">
            <h2 className="text-2xl font-semibold text-slate-900">Feedback</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-emerald-50 p-4">
                <p className="text-sm text-emerald-700">Score</p>
                <p className="mt-1 text-2xl font-bold text-emerald-800">{feedback.score}/10</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-sm text-slate-500">Role / Difficulty</p>
                <p className="mt-1 text-slate-800">
                  {role} / {difficulty}
                </p>
              </div>
            </div>

            {isBehavioralFeedback(feedback) ? (
              <div className="space-y-4 rounded-lg border border-slate-200 p-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["Situation", feedback.STAR.situation],
                    ["Task", feedback.STAR.task],
                    ["Action", feedback.STAR.action],
                    ["Result", feedback.STAR.result],
                  ].map(([label, status]) => (
                    <div key={label} className="rounded-lg bg-slate-50 p-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-semibold text-slate-900">{label}</p>
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-semibold ${
                            status === "good"
                              ? "bg-emerald-100 text-emerald-700"
                              : status === "weak"
                                ? "bg-amber-100 text-amber-700"
                                : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {status === "good" ? "✔" : status === "weak" ? "◐" : "✖"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <p className="font-semibold text-slate-900">Strengths:</p>
                  <ul className="mt-2 space-y-1 pl-5">
                    {feedback.strengths.map((point, idx) => (
                      <li key={idx} className="list-disc text-slate-700">
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="font-semibold text-slate-900">Improvements:</p>
                  <ul className="mt-2 space-y-1 pl-5">
                    {feedback.improvements.map((point, idx) => (
                      <li key={idx} className="list-disc text-slate-700">
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="font-semibold text-slate-900">Ideal Answer:</p>
                  <p className="mt-1 text-slate-700">{feedback.idealAnswer}</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4 rounded-lg border border-slate-200 p-4">
                <div>
                  <p className="font-semibold text-slate-900">Strengths:</p>
                  {Array.isArray(feedback.strengths) ? (
                    <ul className="mt-2 space-y-1 pl-5">
                      {feedback.strengths.map((point, idx) => (
                        <li key={idx} className="list-disc text-slate-700">
                          {point}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-700">{feedback.strengths}</p>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">Weaknesses:</p>
                  {Array.isArray(feedback.weaknesses) ? (
                    <ul className="mt-2 space-y-1 pl-5">
                      {feedback.weaknesses.map((point, idx) => (
                        <li key={idx} className="list-disc text-slate-700">
                          {point}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-700">{feedback.weaknesses}</p>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-slate-900">Ideal Answer:</p>
                  <p className="mt-1 text-slate-700">{feedback.idealAnswer}</p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={nextQuestion}
                disabled={loading}
                className="rounded-lg bg-slate-900 px-5 py-3 font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-500"
              >
                {loading ? "Loading..." : "Next Question"}
              </button>
              <button
                type="button"
                onClick={resetInterview}
                className="rounded-lg border border-slate-300 bg-white px-5 py-3 font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Start New Interview
              </button>
            </div>
          </div>
        )}

        {error && (
          <p className="mt-6 rounded-md bg-red-50 px-4 py-3 text-red-700">Error: {error}</p>
        )}
      </section>
    </main>
  );
}

export default App;
