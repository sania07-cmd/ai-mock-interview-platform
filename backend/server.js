require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectMongo = require("./config/mongodb");
const authRoutes = require("./routes/authRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const Interview = require("./models/Interview");
const { callGroq, safeJSONParse } = require("./groq");

const app = express();
const PORT = process.env.PORT || 5000;
const FALLBACK_QUESTION_BY_ROLE = {
  frontend: {
    easy: "What is HTML?",
    medium: "Explain React virtual DOM",
    hard: "How does React reconciliation work?",
  },
  backend: {
    easy: "What is a server?",
    medium: "What is REST API?",
    hard: "Explain microservices architecture",
  },
  hr: {
    easy: "Tell me about yourself",
    medium: "Describe a challenge you faced",
    hard: "Tell me about a failure",
  },
};

const FALLBACK_QUESTION_BY_MODE = {
  behavioral: "Tell me about a time you solved a difficult problem with a team.",
};

const FALLBACK_FEEDBACK = {
  score: 7,
  strengths: ["Clear answer"],
  weaknesses: ["Needs more detail"],
  idealAnswer: "Use structured explanation with example",
};

const FALLBACK_STAR_FEEDBACK = {
  score: 7,
  STAR: {
    situation: "good",
    task: "good",
    action: "good",
    result: "missing",
  },
  strengths: ["The answer gives relevant context.", "The response shows some action taken."],
  improvements: ["State the result more clearly.", "Add specific details for each STAR step."],
  idealAnswer: "Situation: describe the context. Task: state your responsibility. Action: explain what you did. Result: share the outcome.",
};

// In-memory session store: userId -> { askedQuestions: [] }
const sessions = {};
const MAX_QUESTION_HISTORY = 10;

let isProcessing = false;

app.use(cors());
app.use(express.json());
app.set('json spaces', 2); // Pretty-print JSON responses with indentation
app.use("/api/auth", authRoutes);
app.use("/api/interviews", interviewRoutes);

function getFallbackQuestion(role, difficulty) {
  return FALLBACK_QUESTION_BY_ROLE?.[role]?.[difficulty] || "Tell me about yourself";
}

function getFallbackQuestionByMode(mode, role, difficulty) {
  if (mode === "behavioral") {
    return FALLBACK_QUESTION_BY_MODE.behavioral;
  }

  return getFallbackQuestion(role, difficulty);
}

function getOrCreateSession(userId) {
  if (!sessions[userId]) {
    sessions[userId] = { askedQuestionsByMode: { technical: [], behavioral: [] } };
  }
  return sessions[userId];
}

function getQuestionHistory(session, mode) {
  const normalizedMode = mode === "behavioral" ? "behavioral" : "technical";

  if (!session.askedQuestionsByMode) {
    session.askedQuestionsByMode = { technical: [], behavioral: [] };
  }

  if (!session.askedQuestionsByMode[normalizedMode]) {
    session.askedQuestionsByMode[normalizedMode] = [];
  }

  return session.askedQuestionsByMode[normalizedMode];
}

function formatPreviousQuestions(questions) {
  if (!questions || questions.length === 0) {
    return "None";
  }
  return questions.map((q, i) => `${i + 1}. ${q}`).join("\n");
}

function normalizeFeedback(parsedFeedback, question) {
  if (!parsedFeedback || typeof parsedFeedback !== "object") {
    return null;
  }

  const score = Number(parsedFeedback.score);
  const strengths = Array.isArray(parsedFeedback.strengths)
    ? parsedFeedback.strengths.slice(0, 2)
    : typeof parsedFeedback.strengths === "string"
      ? [parsedFeedback.strengths]
      : [];
  const weaknesses = Array.isArray(parsedFeedback.weaknesses)
    ? parsedFeedback.weaknesses.slice(0, 2)
    : typeof parsedFeedback.weaknesses === "string"
      ? [parsedFeedback.weaknesses]
      : [];

  const idealAnswer =
    typeof parsedFeedback.ideal_answer === "string"
      ? parsedFeedback.ideal_answer
      : typeof parsedFeedback.idealAnswer === "string"
        ? parsedFeedback.idealAnswer
        : `A strong response to "${question}" should define the concept, provide one real-world example, and mention best practices.`;

  return {
    score: Number.isFinite(score) ? score : FALLBACK_FEEDBACK.score,
    strengths: strengths.length ? strengths : FALLBACK_FEEDBACK.strengths,
    weaknesses: weaknesses.length ? weaknesses : FALLBACK_FEEDBACK.weaknesses,
    idealAnswer,
  };
}

function normalizeBehavioralFeedback(parsedFeedback, question) {
  if (!parsedFeedback || typeof parsedFeedback !== "object") {
    return null;
  }

  const score = Number(parsedFeedback.score);
  const star = parsedFeedback.STAR && typeof parsedFeedback.STAR === "object" ? parsedFeedback.STAR : {};
  const strengths = Array.isArray(parsedFeedback.strengths)
    ? parsedFeedback.strengths.slice(0, 2)
    : typeof parsedFeedback.strengths === "string"
      ? [parsedFeedback.strengths]
      : [];
  const improvements = Array.isArray(parsedFeedback.improvements)
    ? parsedFeedback.improvements.slice(0, 2)
    : typeof parsedFeedback.improvements === "string"
      ? [parsedFeedback.improvements]
      : [];

  const normalizeStarValue = (value) => {
    if (["good", "missing", "weak"].includes(value)) {
      return value;
    }

    return "missing";
  };

  const idealAnswer =
    typeof parsedFeedback.ideal_answer === "string"
      ? parsedFeedback.ideal_answer
      : `Situation: explain the context. Task: define your responsibility. Action: describe specific steps. Result: share the outcome for "${question}".`;

  return {
    score: Number.isFinite(score) ? score : FALLBACK_STAR_FEEDBACK.score,
    STAR: {
      situation: normalizeStarValue(star.situation),
      task: normalizeStarValue(star.task),
      action: normalizeStarValue(star.action),
      result: normalizeStarValue(star.result),
    },
    strengths: strengths.length ? strengths : FALLBACK_STAR_FEEDBACK.strengths,
    improvements: improvements.length ? improvements : FALLBACK_STAR_FEEDBACK.improvements,
    idealAnswer,
  };
}

async function saveInterviewAttempt({ userId, role, mode, difficulty, question, answer, score, feedback }) {
  if (!process.env.MONGODB_URI && !process.env.MONGO_URI) {
    return;
  }

  if (!userId || !role) {
    return;
  }

  await Interview.create({
    userId,
    role,
    mode: mode === "behavioral" ? "behavioral" : "technical",
    difficulty: difficulty || "",
    question: question || "",
    answer: answer || "",
    score: typeof score === "number" ? score : Number(score) || 0,
    feedback: feedback || {},
  });
}

app.get("/", (_req, res) => {
  res.send("API is running");
});

app.post("/start-interview", async (req, res) => {
  if (isProcessing) {
    return res.status(429).json({ error: "Request already in progress" });
  }

  isProcessing = true;

  try {
    const { role, difficulty, userId, mode } = req.body || {};
    const fallbackQuestion = getFallbackQuestionByMode(mode, role, difficulty);

    if (!process.env.GROQ_API_KEY) {
      return res.json({ question: fallbackQuestion });
    }

    // Get or create user session
    const session = getOrCreateSession(userId || "default");
    const previousQuestions = getQuestionHistory(session, mode);
    const previousQuestionsText = formatPreviousQuestions(previousQuestions);

    const isBehavioral = mode === "behavioral";
    const prompt = isBehavioral
      ? [
          "Generate ONE behavioral interview question.",
          "",
          `Role: ${role}`,
          `Difficulty: ${difficulty}`,
          "",
          "Avoid repeating these previous questions:",
          previousQuestionsText,
          "",
          "Rules:",
          "- Ask about real-life experience",
          "- Focus on teamwork, conflict, leadership, failure, or achievements",
          "- Keep question concise",
          "- Do NOT repeat or rephrase previous questions",
          "Return only the question.",
        ].join("\n")
      : [
          "Generate ONE interview question.",
          "",
          `Role: ${role}`,
          `Difficulty: ${difficulty}`,
          "",
          "Avoid repeating these previous questions:",
          previousQuestionsText,
          "",
          "Rules:",
          "- Do NOT repeat or rephrase previous questions",
          "- Cover a new concept each time",
          "- Be concise and practical",
          "- No explanation",
          "Return only the question.",
        ].join("\n");

    const generatedQuestion = await callGroq(prompt, 0.7);

    if (generatedQuestion) {
      // Store the question in session history
      previousQuestions.push(generatedQuestion);

      // Limit history size
      if (previousQuestions.length > MAX_QUESTION_HISTORY) {
        previousQuestions.shift();
      }

      console.log(`Generated question for user ${userId || "default"} (mode: ${mode || "technical"}, total: ${previousQuestions.length})`);
      return res.json({ question: generatedQuestion });
    }

    return res.json({ question: fallbackQuestion });
  } catch (error) {
    console.error("/start-interview error:", error);
    const { role, difficulty, mode } = req.body || {};
    return res.json({ question: getFallbackQuestionByMode(mode, role, difficulty) });
  } finally {
    isProcessing = false;
  }
});

app.post("/evaluate-answer", async (req, res) => {
  if (isProcessing) {
    return res.status(429).json({ error: "Request already in progress" });
  }

  isProcessing = true;
  let isBehavioral = false;

  try {
    const { question, answer, role, mode } = req.body || {};
    const trimmedAnswer = String(answer || "").trim().slice(0, 500);

    if (!question || !trimmedAnswer) {
      return res.status(400).json({ error: "Both question and answer are required" });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.json(FALLBACK_FEEDBACK);
    }

    isBehavioral = mode === "behavioral";
    const prompt = isBehavioral
      ? [
          "You are an HR interviewer.",
          "",
          "Evaluate the candidate's answer using the STAR method.",
          "",
          `Question:\n${question}`,
          "",
          `Answer:\n${trimmedAnswer}`,
          "",
          "Analyze:",
          "- Situation: Is context clearly explained?",
          "- Task: Is responsibility defined?",
          "- Action: Are specific actions described?",
          "- Result: Is outcome clearly stated?",
          "",
          "Return ONLY valid JSON:",
          "",
          '{',
          '  "score": number (0-10),',
          '  "STAR": {',
          '    "situation": "good | missing | weak",',
          '    "task": "good | missing | weak",',
          '    "action": "good | missing | weak",',
          '    "result": "good | missing | weak"',
          '  },',
          '  "strengths": ["point1", "point2"],',
          '  "improvements": ["point1", "point2"],',
          '  "ideal_answer": "example STAR structured answer (max 4 lines)"',
          '}',
          "",
          "Rules:",
          "- Be specific",
          "- Do not give generic feedback",
          "- Keep output concise",
          "- strengths/improvements must be arrays",
        ].join("\n")
      : [
          "You are a strict and experienced technical interviewer.",
          "",
          "Evaluate the candidate's answer.",
          "",
          `Role: ${role || "unknown"}`,
          "",
          `Question:\n${question}`,
          "",
          `Answer:\n${trimmedAnswer}`,
          "",
          "Evaluation criteria:",
          "- correctness",
          "- clarity",
          "- depth of explanation",
          "",
          "Be specific. Avoid generic statements like 'good answer'.",
          "",
          "Return ONLY valid JSON in this exact format:",
          "",
          '{',
          '  "score": number (0-10),',
          '  "strengths": ["point 1", "point 2"],',
          '  "weaknesses": ["point 1", "point 2"],',
          '  "ideal_answer": "max 3 lines"',
          '}',
          "",
          "Rules:",
          "- strengths MUST be an array of separate points",
          "- weaknesses MUST be an array of separate points",
          "- each point must be a short sentence",
          "- DO NOT combine multiple points into one string",
          "- DO NOT return text outside JSON",
          "- keep output concise",
        ].join("\n");

    const responseText = await callGroq(prompt, 0.5);

    if (!responseText) {
      return res.json(isBehavioral ? FALLBACK_STAR_FEEDBACK : FALLBACK_FEEDBACK);
    }

    const parsed = safeJSONParse(responseText);
    const normalizedFeedback = isBehavioral
      ? normalizeBehavioralFeedback(parsed, question)
      : normalizeFeedback(parsed, question);

    if (!normalizedFeedback) {
      return res.json(isBehavioral ? FALLBACK_STAR_FEEDBACK : FALLBACK_FEEDBACK);
    }

    return res.json(normalizedFeedback);
  } catch (error) {
    console.error("/evaluate-answer error:", error);
    return res.json(isBehavioral ? FALLBACK_STAR_FEEDBACK : FALLBACK_FEEDBACK);
  } finally {
    isProcessing = false;
  }
});

app.post("/reset-interview", (_req, res) => {
  try {
    const { userId } = _req.body || {};
    const targetUserId = userId || "default";

    if (sessions[targetUserId]) {
      delete sessions[targetUserId];
      console.log(`Session reset for user ${targetUserId}`);
    }

    return res.json({ success: true, message: `Session cleared for ${targetUserId}` });
  } catch (error) {
    console.error("/reset-interview error:", error);
    return res.status(400).json({ error: "Failed to reset session" });
  }
});

async function startServer() {
  try {
    await connectMongo();
  } catch (error) {
    console.error("Mongo connection error:", error.message);
  }

  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
}

startServer();
