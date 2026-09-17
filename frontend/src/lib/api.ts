/**
 * API fetch wrapper.
 * In production (Vercel), always uses relative URLs (same origin).
 * In local dev, uses NEXT_PUBLIC_BACKEND_URL if set.
 */
export const apiBase = typeof window !== "undefined" && window.location.hostname !== "localhost"
  ? ""  // Production: always same origin
  : (process.env.NEXT_PUBLIC_BACKEND_URL || "");

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  const ls = localStorage.getItem("token") || localStorage.getItem("session-token");
  if (ls) return ls;
  const match = document.cookie.match(/(?:^|; )session-token=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function apiFetchHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
}

export async function apiFetch(
  path: string,
  init?: RequestInit
): Promise<Response> {
  return fetch(`${apiBase}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...apiFetchHeaders(),
      ...init?.headers,
    },
  });
}
