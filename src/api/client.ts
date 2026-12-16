import { API_BASE, getApiKeys, REQUEST_TIMEOUT_MS } from './config';
import { encryptReqBody } from './encryption';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** The token is missing, expired or revoked: the user has to log in again. */
export class UnauthorizedError extends ApiError {}

/** Headers every taxit request carries, as in the other apps: API key, plus the login token when there is one. */
export function apiHeaders(token?: string): Record<string, string> {
  return {
    'x-api-key': getApiKeys().publicKey,
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

type RequestOptions = {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string;
  query?: Record<string, string>;
};

/**
 * JSON request to the taxit API. Bodies are sent encrypted (`{ encrypted, mobile: true }`).
 * Never logs bodies: responses hold personal and bank data.
 */
export async function request<T>(path: string, { method = 'GET', body, token, query }: RequestOptions = {}): Promise<T> {
  const url = new URL(API_BASE + path);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);

  const headers = {
    Accept: 'application/json',
    ...(body !== undefined && { 'Content-Type': 'application/json' }),
    ...apiHeaders(token),
  };
  const payload = body !== undefined ? JSON.stringify(encryptReqBody(body)) : undefined;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method,
      headers,
      body: payload,
      signal: controller.signal,
    });
  } catch (e) {
    // Expo's native fetch rejects a cancelled request with "Fetch request has been canceled",
    // not an AbortError, so check the signal rather than the error's name.
    const aborted = controller.signal.aborted;
    console.log(e)
    throw new ApiError(aborted ? 'The server took too long to answer. Try again.' : 'No connection. Check your internet and try again.', 0);
  } finally {
    clearTimeout(timeout);
  }

  const json: unknown = await res.json().catch(() => undefined);
  const message = messageOf(json);
  if (res.status === 401) throw new UnauthorizedError(message ?? 'Your session has expired. Log in again.', 401);
  if (!res.ok) throw new ApiError(message ?? `Request failed (${res.status})`, res.status);
  return json as T;
}

function messageOf(json: unknown): string | undefined {
  if (json && typeof json === 'object' && 'message' in json && typeof json.message === 'string') return json.message;
  return undefined;
}
