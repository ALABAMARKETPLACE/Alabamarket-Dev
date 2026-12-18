import API from "@/config/API";
import { store } from "@/redux/store/store";
import { message } from "antd";
import { parseApiMessage } from "@/util/parseApiError";
import { storeToken, clearToken } from "@/redux/slice/authSlice";

const getFullUrl = (url: string): string => {
  if (!url) return "";
  try {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      return url;
    }
    const baseUrl = API.BASE_URL.endsWith("/")
      ? API.BASE_URL
      : `${API.BASE_URL}/`;
    return new URL(url, baseUrl).toString();
  } catch {
    const baseUrl = API.BASE_URL.endsWith("/")
      ? API.BASE_URL
      : `${API.BASE_URL}/`;
    return baseUrl + url;
  }
};

interface AuthState {
  Auth?: {
    token?: string;
    refreshToken?: string | null;
  };
}

// ── Token refresh ─────────────────────────────────────────────────────────────
// Single in-flight refresh; all concurrent 401s share one Promise
let refreshPromise: Promise<string | null> | null = null;

async function doRefresh(): Promise<string | null> {
  const state = store.getState() as AuthState;
  const refreshToken = state?.Auth?.refreshToken;

  if (!refreshToken) {
    store.dispatch(clearToken());
    if (typeof window !== "undefined") window.location.href = "/login";
    return null;
  }

  try {
    const resp = await fetch(getFullUrl(API.USER_REFRESH_TOKEN), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (!resp.ok) throw new Error("Refresh failed");

    const data = await resp.json();
    const newToken: string =
      data?.data?.token ?? data?.token ?? data?.accessToken ?? data?.data?.accessToken ?? "";
    const newRefresh: string =
      data?.data?.refreshToken ?? data?.refreshToken ?? refreshToken;

    if (!newToken) throw new Error("No token in refresh response");

    store.dispatch(storeToken({ token: newToken, refreshToken: newRefresh }));
    return newToken;
  } catch {
    store.dispatch(clearToken());
    if (typeof window !== "undefined") window.location.href = "/login";
    return null;
  }
}

function getRefreshedToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = doRefresh().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

// Wraps fetch for authenticated requests: retries once after a 401 refresh.
// Only triggers refresh when the original request carried a Bearer token —
// guest API calls have no auth header and should never cause a login redirect.
async function authFetch(url: string, init: RequestInit): Promise<Response> {
  const resp = await fetch(url, init);

  if (resp.status === 401) {
    const reqHeaders = init.headers as Record<string, string> | undefined;
    const hadToken = reqHeaders?.["Authorization"]?.startsWith("Bearer ");

    if (hadToken) {
      const newToken = await getRefreshedToken();
      if (newToken) {
        const retryHeaders = new Headers(init.headers as HeadersInit);
        retryHeaders.set("Authorization", `Bearer ${newToken}`);
        return fetch(url, { ...init, headers: retryHeaders });
      }
    }
  }

  return resp;
}
// comss
const GET = async (
  url: string,
  params: Record<string, unknown> = {},
  signal: AbortSignal | null = null,
  opts?: { token?: string; headers?: Record<string, string> },
) => {
  try {
    const state = store.getState() as AuthState;
    const token: string = opts?.token ?? state?.Auth?.token ?? "";
    const authHeader: Record<string, string> =
      typeof token === "string" && token.trim().length > 0
        ? { Authorization: `Bearer ${token}` }
        : {};
    // Convert params to string-compatible format for URLSearchParams
    const cleanParams = Object.entries(params).reduce(
      (acc, [key, value]) => {
        if (value !== undefined && value !== null) {
          acc[key] = String(value);
        }
        return acc;
      },
      {} as Record<string, string>,
    );

    const queryParams = new URLSearchParams(cleanParams).toString();
    const URL = queryParams ? url + `?${queryParams}` : url;
    const response = await authFetch(getFullUrl(URL), {
      ...(signal && { signal }),
      method: "GET",
      headers: {
        Accept: "application/json",
        ...authHeader,
        ...(opts?.headers ?? {}),
      },
    });
    if (!response.ok) {
      let messageText = "An unexpected error occurred. Please try again.";
      try {
        const raw = await response.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            messageText = parseApiMessage(parsed?.message, messageText);
          } catch {
            messageText = raw;
          }
        }
      } catch {}
      const apiError = new Error(messageText);
      (apiError as Error & { status?: number }).status = response.status;
      throw apiError;
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};

const POST = async (
  url: string,
  body: Record<string, unknown> | FormData = {},
  signal: AbortSignal | null = null,
) => {
  try {
    const state = store.getState() as AuthState;
    const token: string = state?.Auth?.token ?? "";
    const authHeader: Record<string, string> =
      typeof token === "string" && token.trim().length > 0
        ? { Authorization: `Bearer ${token}` }
        : {};
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const response = await authFetch(getFullUrl(url), {
      ...(signal && { signal }),
      method: "POST",
      headers: {
        ...(isForm ? {} : { Accept: "application/json", "Content-Type": "application/json" }),
        ...authHeader,
      },
      body: isForm ? (body as FormData) : JSON.stringify(body),
    });
    if (!response.ok) {
      let messageText = "An unexpected error occurred. Please try again.";
      try {
        const raw = await response.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            messageText = parseApiMessage(parsed?.message, messageText);
          } catch {
            messageText = raw;
          }
        }
      } catch {}
      const apiError = new Error(messageText);
      (apiError as Error & { status?: number }).status = response.status;
      throw apiError;
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};

// Public POST function that doesn't require authentication (for guest checkout)
const PUBLIC_POST = async (
  url: string,
  body: Record<string, unknown> = {},
  signal: AbortSignal | null = null,
  opts?: { headers?: Record<string, string> },
) => {
  try {
    const response = await fetch(getFullUrl(url), {
      ...(signal && { signal }),
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(opts?.headers ?? {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      let messageText = "An unexpected error occurred. Please try again.";
      try {
        const raw = await response.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            messageText = parseApiMessage(parsed?.message, messageText);
          } catch {
            messageText = raw;
          }
        }
      } catch {}
      const apiError = new Error(messageText);
      (apiError as Error & { status?: number }).status = response.status;
      throw apiError;
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};

const PUT = async (
  url: string,
  body: Record<string, unknown> | FormData,
  signal: AbortSignal | null = null,
) => {
  try {
    const state = store.getState() as AuthState;
    const token: string = state?.Auth?.token ?? "";
    const authHeader: Record<string, string> =
      typeof token === "string" && token.trim().length > 0
        ? { Authorization: `Bearer ${token}` }
        : {};
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const response = await authFetch(getFullUrl(url), {
      ...(signal && { signal }),
      method: "PUT",
      headers: {
        ...(isForm ? {} : { Accept: "application/json", "Content-Type": "application/json" }),
        ...authHeader,
      },
      body: isForm ? (body as FormData) : JSON.stringify(body),
    });
    if (!response.ok) {
      let messageText = "An unexpected error occurred. Please try again.";
      try {
        const raw = await response.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            messageText = parseApiMessage(parsed?.message, messageText);
          } catch {
            messageText = raw;
          }
        }
      } catch {}
      const apiError = new Error(messageText);
      (apiError as Error & { status?: number }).status = response.status;
      throw apiError;
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};

const PATCH = async (
  url: string,
  body: Record<string, unknown> | FormData,
  signal: AbortSignal | null = null,
) => {
  try {
    const state = store.getState() as AuthState;
    const token: string = state?.Auth?.token ?? "";
    const authHeader: Record<string, string> =
      typeof token === "string" && token.trim().length > 0
        ? { Authorization: `Bearer ${token}` }
        : {};
    const isForm = typeof FormData !== "undefined" && body instanceof FormData;
    const response = await authFetch(getFullUrl(url), {
      ...(signal && { signal }),
      method: "PATCH",
      headers: {
        ...(isForm ? {} : { Accept: "application/json", "Content-Type": "application/json" }),
        ...authHeader,
      },
      body: isForm ? (body as FormData) : JSON.stringify(body),
    });
    if (!response.ok) {
      let messageText = "An unexpected error occurred. Please try again.";
      try {
        const raw = await response.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            messageText = parseApiMessage(parsed?.message, messageText);
          } catch {
            messageText = raw;
          }
        }
      } catch {}
      const apiError = new Error(messageText);
      (apiError as Error & { status?: number }).status = response.status;
      throw apiError;
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};
const EXCEL_UPLOAD = async (
  file: File,
  category: number,
  subCategory: number,
) => {
  return new Promise(async (resolve, reject) => {
    // const user: any = Store.getState()?.User?.user;
    const state = store.getState();
    const token: string = (state as AuthState)?.Auth?.token ?? " ";

    try {
      if (file) {
        message.loading({
          type: "loading",
          content: "Action in progress..",
          duration: 1,
        });
        const formDataFiles = new FormData();
        formDataFiles.append("file", file);
        formDataFiles.append("category", String(category));
        formDataFiles.append("subCategory", String(subCategory));
        const fileUpload = await fetch(
          `${API.BASE_URL}${API.PRODUCT_UPLOAD_EXCEL}`,
          {
            method: "POST",
            body: formDataFiles,
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        const response = await fileUpload.json();
        resolve(response);
      } else {
        reject("no file selected");
      }
    } catch (err) {
      reject(err);
    }
  });
};
const DELETE = async (
  url: string,
  signal: AbortSignal | null = null,
  body?: Record<string, any>,
) => {
  try {
    const state = store.getState();
    const token: string = (state as AuthState)?.Auth?.token ?? "";
    const authHeader: Record<string, string> =
      typeof token === "string" && token.trim().length > 0
        ? { Authorization: `Bearer ${token}` }
        : {};
    const response = await authFetch(getFullUrl(url), {
      ...(signal && { signal }),
      method: "DELETE",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...authHeader,
      },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (!response.ok) {
      let messageText = "An unexpected error occurred. Please try again.";
      try {
        const raw = await response.text();
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            messageText = parseApiMessage(parsed?.message, messageText);
          } catch {
            messageText = raw;
          }
        }
      } catch {}
      const apiError = new Error(messageText);
      (apiError as Error & { status?: number }).status = response.status;
      throw apiError;
    }
    return await response.json();
  } catch (error) {
    throw error;
  }
};
const COMPRESS_IMAGE = async (file: File) => {
  try {
    if (!file) return Promise.reject(new Error("No Image Is selected.."));
    const formData = new FormData();
    formData.append("file", file);
    const state = store.getState();
    const token: string = (state as AuthState)?.Auth?.token ?? " ";

    const response = await fetch(`${API.BASE_URL}${API.IMAGE_COMPRESS}`, {
      method: "POST",
      body: formData,
      credentials: "include",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await response.json();
    if (!response?.ok)
      return Promise.reject(
        new Error(parseApiMessage(data?.message, "Image upload failed. Please try again.")),
      );
    return { ...data, url: data.Location, status: true };
  } catch (err: unknown) {
    const error = err as Error;
    // Handle CORS errors
    if (
      error.message.includes("CORS") ||
      error.message.includes("Failed to fetch")
    ) {
      return Promise.reject(
        new Error(
          "Image upload service is unavailable. Please try again later.",
        ),
      );
    }
    return Promise.reject(new Error(error.message));
  }
};
const UPLOAD_IMAGES = async (files: File[]) => {
  const state = store.getState();
  const token: string = (state as AuthState)?.Auth?.token ?? " ";

  // const user: any = store.getState()?.User?.user 0;
  return new Promise(async (resolve, reject) => {
    try {
      if (files?.length) {
        message.loading({
          type: "loading",
          content: "Action in progress..",
          duration: 1,
        });
        const formDataFiles = new FormData();
        if (Array.isArray(files)) {
          for (const file of files) {
            formDataFiles.append("files", file);
          }
        }
        const fileUpload = await fetch(
          `${API.BASE_URL}${API.PRODUCT_UPLOAD_IMAGES}`,
          {
            method: "POST",
            body: formDataFiles,
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        const response = await fileUpload.json();
        resolve(response);
      } else {
        reject("no file selected");
      }
    } catch (err) {
      reject(err);
    }
  });
};
const DOCUMENT_UPLOAD = async (file: File) => {
  return new Promise(async (resolve, reject) => {
    try {
      if (file) {
        message.loading({
          type: "loading",
          content: "Action in progress..",
          duration: 1,
        });
        const formDataFiles = new FormData();
        formDataFiles.append("file", file);
        const fileUpload = await fetch(`${API.BASE_URL}${API.FILE_UPLOAD}`, {
          method: "POST",
          body: formDataFiles,
        });
        if (fileUpload.ok) {
          const jsonResponse = await fileUpload.text();
          resolve(jsonResponse);
        } else {
          reject("Failed to upload file");
        }
      } else {
        reject("no file selected");
      }
    } catch (err) {
      reject(err);
    }
  });
};

const VIDEO_UPLOAD = async (file: File) => {
  try {
    if (!file) return Promise.reject(new Error("No video file selected"));

    // Check file size (max 100MB)
    const maxSize = 50 * 1024 * 1024; // 100MB
    if (file.size > maxSize) {
      return Promise.reject(
        new Error("Video file size must be less than 50MB"),
      );
    }

    // Check file type
    const validTypes = [
      "video/mp4",
      "video/mpeg",
      "video/quicktime",
      "video/x-msvideo",
      "video/webm",
    ];
    if (!validTypes.includes(file.type)) {
      return Promise.reject(
        new Error("Please upload a valid video file (MP4, MOV, AVI, WEBM)"),
      );
    }

    message.loading({
      type: "loading",
      content: "Uploading video...",
      duration: 0, // Keep loading until done
      key: "video-upload",
    });

    const formData = new FormData();
    formData.append("file", file);

    const token: string = (store.getState() as AuthState)?.Auth?.token ?? " ";
    const response = await fetch(`${API.BASE_URL}${API.VIDEO_UPLOAD}`, {
      method: "POST",
      body: formData,
      headers: { Authorization: `Bearer ${token}` },
    });

    message.destroy("video-upload");

    if (!response?.ok) {
      const errorText = await response.text();
      let errorMessage = "Failed to upload video";
      try {
        const errorData = JSON.parse(errorText);
        errorMessage = parseApiMessage(errorData?.message, errorMessage);
      } catch {
        errorMessage = errorText || errorMessage;
      }
      return Promise.reject(new Error(errorMessage));
    }

    const data = await response.json();
    message.success("Video uploaded successfully!");
    return { ...data, url: data.url || data.Location, status: true };
  } catch (err: unknown) {
    const error = err as Error;
    message.destroy("video-upload");
    return Promise.reject(new Error(error.message));
  }
};

export {
  GET,
  POST,
  PUBLIC_POST,
  PUT,
  PATCH,
  DELETE,
  COMPRESS_IMAGE,
  DOCUMENT_UPLOAD,
  UPLOAD_IMAGES,
  EXCEL_UPLOAD,
  VIDEO_UPLOAD,
};
