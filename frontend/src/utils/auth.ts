import type { AuthUser } from "../types";

const TOKEN_KEY = "token";
const USER_KEY = "user";

export function getToken(): string {
  if (typeof window === "undefined") {
    return "";
  }

  return window.localStorage.getItem(TOKEN_KEY) || "";
}

export function getUser(): AuthUser | null {
  if (typeof window === "undefined") {
    return null;
  }

  const rawUser = window.localStorage.getItem(USER_KEY);
  if (!rawUser) {
    return null;
  }

  try {
    const parsedUser = JSON.parse(rawUser) as Partial<AuthUser>;
    if (parsedUser && typeof parsedUser === "object") {
      const userId = parsedUser._id || parsedUser.id;
      if (typeof userId === "string" && userId.trim()) {
        return {
          _id: userId,
          id: parsedUser.id || userId,
          name: typeof parsedUser.name === "string" ? parsedUser.name : "",
          email: typeof parsedUser.email === "string" ? parsedUser.email : "",
          createdAt: typeof parsedUser.createdAt === "string" ? parsedUser.createdAt : undefined,
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function setAuth(token: string, user: AuthUser): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  window.localStorage.removeItem("userId");
  window.localStorage.removeItem("mockInterviewUserId");
}

export function isAuthenticated(): boolean {
  return Boolean(getToken() && getUser());
}
