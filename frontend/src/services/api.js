import { Platform } from "react-native";

const STORAGE_API_KEY = "night_radio_api_url";

function getDefaultApiUrl() {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, "");
  }
  if (Platform.OS === "android") {
    return "http://10.0.2.2:3000";
  }
  return "http://localhost:3000";
}

function readPersistedApiUrl() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const saved = window.localStorage.getItem(STORAGE_API_KEY);
      if (saved && /^https?:\/\//i.test(saved)) {
        return saved.replace(/\/+$/, "");
      }
    }
  } catch {}
  return null;
}

let currentApiBaseUrl = readPersistedApiUrl() || getDefaultApiUrl();

export const DEFAULT_API_BASE_URL = getDefaultApiUrl();
export let API_BASE_URL = currentApiBaseUrl;

export function getApiBaseUrl() {
  return currentApiBaseUrl;
}

export function setApiBaseUrl(nextUrl) {
  const cleaned = String(nextUrl || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/.+/i.test(cleaned)) {
    throw new Error("Informe uma URL válida começando com http:// ou https://.");
  }
  currentApiBaseUrl = cleaned;
  API_BASE_URL = cleaned;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_API_KEY, cleaned);
    }
  } catch {}
  return currentApiBaseUrl;
}

export function resetApiBaseUrl() {
  currentApiBaseUrl = DEFAULT_API_BASE_URL;
  API_BASE_URL = DEFAULT_API_BASE_URL;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(STORAGE_API_KEY);
    }
  } catch {}
  return currentApiBaseUrl;
}

export function getStreamUrl(streamPath = "/stream/stream.m3u8") {
  const normalized = streamPath.startsWith("/") ? streamPath : `/${streamPath}`;
  return `${currentApiBaseUrl}${normalized}`;
}

let authToken = null;

export function setAuthToken(token) {
  authToken = token || null;
}

export function getAuthToken() {
  return authToken;
}

export function clearAuthToken() {
  authToken = null;
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

function buildUrl(endpoint, params) {
  const normalizedEndpoint = endpoint.startsWith("/")
    ? endpoint
    : `/${endpoint}`;
  const url = `${currentApiBaseUrl}${normalizedEndpoint}`;

  if (!params) {
    return url;
  }

  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });

  const queryString = searchParams.toString();
  return queryString ? `${url}?${queryString}` : url;
}

function formatErrorMessage(data, status) {
  if (data && typeof data === "object") {
    if (Array.isArray(data.errors) && data.errors.length > 0) {
      const firstIssue = data.errors[0];
      const field = Array.isArray(firstIssue?.path)
        ? firstIssue.path.join(".")
        : "";
      const detail = firstIssue?.message || "";
      if (field && detail) {
        return `${field}: ${detail}`;
      }
      if (detail) {
        return detail;
      }
    }
    if (data.message || data.error) {
      return data.message || data.error;
    }
  }
  if (typeof data === "string" && data.trim()) {
    return data;
  }
  return `Erro na requisição (${status})`;
}

export async function apiRequest(endpoint, options = {}) {
  const {
    method = "GET",
    body,
    rawBody,
    headers = {},
    params,
    token,
    ...rest
  } = options;

  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (body !== undefined && rawBody === undefined) {
    requestHeaders["Content-Type"] = "application/json";
  }

  const bearerToken = token !== undefined ? token : authToken;
  if (bearerToken) {
    requestHeaders.Authorization = `Bearer ${bearerToken}`;
  }

  let response;
  try {
    response = await fetch(buildUrl(endpoint, params), {
      method,
      headers: requestHeaders,
      body:
        rawBody !== undefined
          ? rawBody
          : body !== undefined
            ? JSON.stringify(body)
            : undefined,
      ...rest,
    });
  } catch (networkError) {
    throw new ApiError(
      `Não foi possível conectar à API (${currentApiBaseUrl}). Verifique se o servidor está rodando e acessível.`,
      0,
      networkError
    );
  }

  const contentType = response.headers.get("content-type") || "";
  let data = null;

  if (response.status !== 204) {
    if (contentType.includes("application/json")) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      const text = await response.text();
      data = text || null;
    }
  }

  if (!response.ok) {
    throw new ApiError(formatErrorMessage(data, response.status), response.status, data);
  }

  return data;
}

export const api = {
  get: (endpoint, options = {}) =>
    apiRequest(endpoint, { ...options, method: "GET" }),
  post: (endpoint, body, options = {}) =>
    apiRequest(endpoint, { ...options, method: "POST", body }),
  put: (endpoint, body, options = {}) =>
    apiRequest(endpoint, { ...options, method: "PUT", body }),
  patch: (endpoint, body, options = {}) =>
    apiRequest(endpoint, { ...options, method: "PATCH", body }),
  delete: (endpoint, options = {}) =>
    apiRequest(endpoint, { ...options, method: "DELETE" }),
  checkHealth: () => apiRequest("/", { method: "GET" }),
};

export default api;
