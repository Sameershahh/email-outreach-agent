/**
 * API fetch wrapper.
 * - If NEXT_PUBLIC_BACKEND_URL is set (local dev with separate backend), use it.
 * - Otherwise (Vercel), use relative URLs — API routes are on the same origin.
 */
export const apiBase = process.env.NEXT_PUBLIC_BACKEND_URL || "";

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
