import { fail, json } from "./http";

const COOKIE = "exorchris_session";
const MAX_AGE = 60 * 60 * 24 * 90;

type FailBucket = { count: number; reset: number };
const failures = new Map<string, FailBucket>();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function fixedEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) mismatch |= left[index] ^ right[index];
  return mismatch === 0;
}

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return new Uint8Array(digest);
}

export async function passcodesMatch(input: string, secret: string): Promise<boolean> {
  const left = await sha256(input);
  const right = await sha256(secret);
  return fixedEqual(left, right);
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return bytesToBase64Url(new Uint8Array(signature));
}

type SessionPayload = { exp: number; gen: number };

export async function issueSession(secret: string, generation: number): Promise<string> {
  const payload = bytesToBase64Url(
    new TextEncoder().encode(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + MAX_AGE, admin: true, gen: generation }),
    ),
  );
  const signature = await sign(secret, payload);
  return `${payload}.${signature}`;
}

export async function readSession(request: Request, secret: string): Promise<SessionPayload | null> {
  const token = readCookie(request);
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = await sign(secret, payload);
  let signatureBytes: Uint8Array;
  let expectedBytes: Uint8Array;
  try {
    signatureBytes = base64UrlToBytes(signature);
    expectedBytes = base64UrlToBytes(expected);
  } catch {
    return null;
  }
  if (!fixedEqual(signatureBytes, expectedBytes)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as { exp?: number; gen?: number };
    if (typeof data.exp !== "number" || data.exp <= Date.now() / 1000) return null;
    if (typeof data.gen !== "number" || !Number.isInteger(data.gen)) return null;
    return { exp: data.exp, gen: data.gen };
  } catch {
    return null;
  }
}

export async function currentGeneration(db: D1Database): Promise<number> {
  const row = await db.prepare("select generation from admin_session where id = 1").first<{ generation: number }>();
  if (!row) throw new Error("no such table: admin_session");
  return Number(row.generation);
}

export async function revokeSessions(db: D1Database): Promise<void> {
  await db.prepare("update admin_session set generation = generation + 1 where id = 1").run();
}

function readCookie(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) === COOKIE) return trimmed.slice(eq + 1);
  }
  return null;
}

export async function hasSession(request: Request, secret: string, generation: number): Promise<boolean> {
  const session = await readSession(request, secret);
  return session != null && session.gen === generation;
}

function clientKey(request: Request): string {
  return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}

export function tooManyAttempts(request: Request): boolean {
  const bucket = failures.get(clientKey(request));
  if (!bucket) return false;
  if (bucket.reset < Date.now()) {
    failures.delete(clientKey(request));
    return false;
  }
  return bucket.count >= 8;
}

export function noteFailure(request: Request): void {
  const key = clientKey(request);
  const current = failures.get(key);
  const now = Date.now();
  if (!current || current.reset < now) {
    failures.set(key, { count: 1, reset: now + 10 * 60 * 1000 });
    return;
  }
  current.count += 1;
}

export function clearFailures(request: Request): void {
  failures.delete(clientKey(request));
}

export function sessionCookie(token: string, request: Request, maxAge = MAX_AGE): string {
  const url = new URL(request.url);
  const secure = url.protocol === "https:";
  const expires = new Date(Date.now() + maxAge * 1000).toUTCString();
  const parts = [`${COOKIE}=${token}`, "HttpOnly", "SameSite=Lax", "Path=/", `Max-Age=${maxAge}`, `Expires=${expires}`];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearCookie(request: Request): string {
  return sessionCookie("", request, 0);
}

export function configured(env: { ADMIN_PASSCODE?: string; SESSION_SECRET?: string }): boolean {
  return Boolean(env.ADMIN_PASSCODE && env.SESSION_SECRET);
}

export async function requireAdmin(
  request: Request,
  env: { DB: D1Database; ADMIN_PASSCODE?: string; SESSION_SECRET?: string },
): Promise<Response | null> {
  if (!env.SESSION_SECRET || !env.ADMIN_PASSCODE) {
    return json({ error: "Admin is not configured. Set ADMIN_PASSCODE and SESSION_SECRET." }, 503);
  }
  let generation: number;
  try {
    generation = await currentGeneration(env.DB);
  } catch (error) {
    return fail(error);
  }
  if (!(await hasSession(request, env.SESSION_SECRET, generation))) {
    return json({ error: "Editing is locked." }, 401);
  }
  return null;
}
