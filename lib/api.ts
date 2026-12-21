import { io } from "next/cache";

const API_URL = process.env.API_URL || "http://localhost:4000";

/**
 * Correlation ID shared with the Express API through X-Correlation-ID.
 * Uses Web Crypto when available (browsers and modern Node.js) with a
 * non-cryptographic fallback for older test environments.
 */
export function createCorrelationId(): string {
  const webCrypto = globalThis.crypto as Crypto | undefined;

  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID();
  }

  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    const bytes = webCrypto.getRandomValues(new Uint8Array(16));
    const hex = Array.from(bytes, (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return `cid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function withCorrelationId(
  headers: Record<string, string>,
  correlationId: string,
): Record<string, string> {
  return {
    ...headers,
    "X-Correlation-ID": correlationId,
  };
}

export interface Project {
  slug: string;
  title: string;
  description: string;
}

export interface Skill {
  category: string;
  skills: string[];
}

export interface ContactPayload {
  name: string;
  email: string;
  message: string;
}

export interface ContactResponse {
  success: boolean;
  message?: string;
  error?: string;
}

async function apiRequest<T>(endpoint: string): Promise<T> {
  // Cache Components treats crypto.randomUUID() as an unstable value. io()
  // suspends during prerendering so the ID is produced at request time; it
  // resolves immediately in real requests, cache scopes and the browser.
  await io();
  const correlationId = createCorrelationId();
  const response = await fetch(`${API_URL}${endpoint}`, {
    cache: "no-store",
    headers: withCorrelationId({}, correlationId),
  });

  if (!response.ok) {
    throw new Error(
      `API request failed: ${endpoint} (${response.status}) correlationId=${correlationId}`,
    );
  }

  return response.json() as Promise<T>;
}

export function getProjects(): Promise<Project[]> {
  return apiRequest<Project[]>("/api/projects");
}

export function getSkills(): Promise<Skill[]> {
  return apiRequest<Skill[]>("/api/skills");
}

export function getProfile<T = Record<string, unknown>>(): Promise<T> {
  return apiRequest<T>("/api/profile");
}

export async function submitContact(
  payload: ContactPayload
): Promise<ContactResponse> {
  await io();
  const correlationId = createCorrelationId();
  const response = await fetch(`${API_URL}/api/contact`, {
    method: "POST",
    headers: withCorrelationId(
      { "Content-Type": "application/json" },
      correlationId,
    ),
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const result = (await response.json()) as ContactResponse;

  if (!response.ok) {
    throw new Error(
      `${result.error || "Failed to submit contact form."} correlationId=${correlationId}`,
    );
  }

  return result;
}
