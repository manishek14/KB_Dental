/**
 * Thin typed fetch wrapper for calling the Orchard Core backend
 * (Banafsheh.Web host). Configure the backend origin via the
 * NEXT_PUBLIC_API_BASE_URL environment variable.
 */
export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiFetchOptions = RequestInit & {
  searchParams?: Record<string, string>;
};

export async function apiFetch<TResponse>(
  path: string,
  { searchParams, ...init }: ApiFetchOptions = {}
): Promise<TResponse> {
  const search = searchParams
    ? `?${new URLSearchParams(searchParams).toString()}`
    : "";

  const response = await fetch(
    `${API_BASE_URL}/${path.replace(/^\/+/, "")}${search}`,
    {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    }
  );

  if (!response.ok) {
    throw new ApiError(response.status, `API request failed: ${response.status}`);
  }

  return (await response.json()) as TResponse;
}

export const api = {
  get<TResponse>(path: string, options: ApiFetchOptions = {}) {
    return apiFetch<TResponse>(path, { method: "GET", ...options });
  },
  post<TResponse>(path: string, body?: unknown, options: ApiFetchOptions = {}) {
    return apiFetch<TResponse>(path, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      ...options,
    });
  },
};
