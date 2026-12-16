/* eslint-disable @typescript-eslint/no-explicit-any -- these take raw axios
   errors, whose shape is not known until inspected at runtime. */

// How long to wait on the backend before giving up on a login.
export const LOGIN_TIMEOUT_MS = 60000;

/**
 * Pulls a usable string out of a backend error body. The API answers with
 * either `message: "text"` or `message: { message: "text" | ["text"] }`, so a
 * naive read can yield an object that stringifies to "[object Object]".
 */
export const backendMessage = (error: any): string | null => {
  const raw = error?.response?.data?.message;
  if (typeof raw === "string" && raw.trim()) return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string") return raw[0];
  const nested = raw?.message;
  if (typeof nested === "string" && nested.trim()) return nested;
  if (Array.isArray(nested) && typeof nested[0] === "string") return nested[0];
  return null;
};

/**
 * Describes failures where the request never got a usable answer from the
 * backend — timeout, unreachable host, server error. Returns null when the
 * backend did reply with a 4xx, i.e. the credentials themselves were refused,
 * which each provider words for itself.
 *
 * Without this every failure was reported as "Invalid email or password", so a
 * slow or unreachable backend looked to the user like a wrong password.
 */
export const describeTransportFailure = (error: any): string | null => {
  const code = error?.code;

  // axios aborts a timed-out request with ECONNABORTED; some platforms report
  // ETIMEDOUT. The message check catches axios versions that only set that.
  if (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    /timeout/i.test(String(error?.message ?? ""))
  ) {
    return `The server took too long to respond (over ${Math.round(
      LOGIN_TIMEOUT_MS / 1000,
    )}s). Please check your connection and try again.`;
  }

  // No response object at all: DNS failure, refused connection, or offline.
  if (!error?.response) {
    return "Could not reach the server. Please check your connection and try again.";
  }

  const status = error.response.status;

  if (status === 429) {
    return "Too many login attempts. Please wait a moment and try again.";
  }

  if (status >= 500) {
    return "The server is having trouble right now. Please try again shortly.";
  }

  // 4xx — the backend answered and refused the credentials.
  return null;
};
