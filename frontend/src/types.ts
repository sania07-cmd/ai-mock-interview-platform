export type Role = "frontend" | "backend" | "hr";

export type Difficulty = "easy" | "medium" | "hard";

export type Mode = "technical" | "behavioral";

export type QuestionResponse = {
  question: string;
};

export type TechnicalFeedbackResponse = {
  score: number;
  strengths: string | string[];
  weaknesses: string | string[];
  idealAnswer: string;
};

export type BehavioralFeedbackResponse = {
  score: number;
  STAR: {
    situation: "good" | "missing" | "weak";
    task: "good" | "missing" | "weak";
    action: "good" | "missing" | "weak";
    result: "good" | "missing" | "weak";
  };
  strengths: string[];
  improvements: string[];
  idealAnswer: string;
};

export type FeedbackResponse = TechnicalFeedbackResponse | BehavioralFeedbackResponse;

export type InterviewRecord = {
  _id: string;
  userId: string;
  role: string;
  mode: Mode;
  difficulty: string;
  question: string;
  answer: string;
  score: number;
  feedback: Record<string, unknown>;
  createdAt: string;
};

export type AuthUser = {
  _id: string;
  id: string;
  name: string;
  email: string;
  createdAt?: string;
};

export type AuthResponse = {
  token: string;
  user: AuthUser;
};
