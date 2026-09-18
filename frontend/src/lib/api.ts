/**
 * API fetch wrapper.
 * Always proxies to the separate backend service via NEXT_PUBLIC_API_URL.
 * In local dev: http://localhost:4000
 * In production: https://<backend-vercel-domain>
 */
export const apiBase = process.env.NEXT_PUBLIC_API_URL || "";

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
