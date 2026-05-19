import { getUser } from "./auth";

export function createUserId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateUserId(): string {
  if (typeof window === "undefined") {
    return createUserId();
  }

  const authUser = getUser();
  if (authUser?._id) {
    return authUser._id;
  }

  if (authUser?.id) {
    return authUser.id;
  }

  const storedAuthUser = window.localStorage.getItem("user");
  if (storedAuthUser) {
    try {
      const parsedUser = JSON.parse(storedAuthUser) as { _id?: string; id?: string };
      if (parsedUser?._id) {
        return parsedUser._id;
      }

      if (parsedUser?.id) {
        return parsedUser.id;
      }
    } catch {
      // Fall through to legacy/local fallback.
    }
  }

  const storedUserId = window.localStorage.getItem("userId") || window.localStorage.getItem("mockInterviewUserId");
  const nextUserId = storedUserId || createUserId();
  window.localStorage.setItem("userId", nextUserId);
  window.localStorage.setItem("mockInterviewUserId", nextUserId);
  return nextUserId;
}

export function getCurrentUserId(): string {
  return getOrCreateUserId();
}
