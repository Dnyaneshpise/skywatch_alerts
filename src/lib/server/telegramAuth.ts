// Telegram-based login for SkyWatch.
//
// Flow:
//   1. request-otp  - user submits their Telegram @username. We look up the
//      `telegramAccounts/{username}` index (maintained by the webhook when a
//      user links Telegram) and send a 6-digit OTP to the linked chat.
//   2. verify-otp  - validates the OTP and returns the list of SkyWatch
//      accounts linked to that Telegram username (usually 1, can be many when
//      several users share the same Telegram account).
//   3. finalize    - mints a Firebase custom token for the chosen account and
//      the client signs in with it via `signInWithCustomToken` from the SDK.
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import {
  firestoreRequest,
  firestoreRunQuery,
  fromFirestoreFields,
  readServiceAccount,
  signJwt,
  toFirestoreFields,
  type FirestoreDocument,
  type FirestoreValue,
} from "@/lib/server/firebaseRest";
import { sendTelegramMessage } from "@/lib/server/telegramMessage";

// Audience used by the Firebase Admin SDK when it mints custom tokens.
// Firebase Auth accepts this audience when exchanging the custom token for an
// ID token through the SignInWithCustomToken endpoint (and the web SDK uses
// the exact same value internally).
const FIREBASE_AUDIENCE =
  "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

export type TelegramLinkedAccount = {
  userId: string;
  email?: string;
  displayName?: string;
  chatId?: string;
  connectedAt?: string;
};

export type OtpRequest = {
  token: string;
  expiresAt: string;
};

export class TelegramAuthError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "TelegramAuthError";
    this.status = status;
  }
}

export function normalizeTelegramUsername(raw: string): string {
  return String(raw).trim().toLowerCase().replace(/^@/, "");
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9_]{1,64}$/.test(username);
}

function generateOtp(): string {
  // 6 decimal digits generated from secure random bytes.
  const bytes = randomBytes(6);
  let otp = "";
  for (const byte of bytes) {
    otp += String(byte % 10);
  }
  return otp;
}

function hashOtp(otp: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${otp}`).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Writes the FULL `telegramAccounts` index document.
 *
 * IMPORTANT: the Firestore REST API PATCH REPLACES the whole document with the
 * submitted fields (verified empirically) - it does NOT merge. So every write
 * here must include every field that must persist: accounts + updatedAt (+ the
 * pendingOtpToken pointer when one exists), otherwise fields get wiped.
 */
async function writeAccountsIndex(
  username: string,
  accounts: TelegramLinkedAccount[],
  pendingOtpToken = "",
): Promise<void> {
  const fields: Record<string, unknown> = {
    accounts,
    updatedAt: new Date().toISOString(),
  };
  if (pendingOtpToken) fields.pendingOtpToken = pendingOtpToken;

  await firestoreRequest(`telegramAccounts/${username}`, {
    method: "PATCH",
    body: JSON.stringify({
      fields: toFirestoreFields(fields),
    }),
  });
}

type RunQueryDocument = {
  document?: {
    name?: string;
    fields?: Record<string, FirestoreValue>;
  };
};

/**
 * The Firestore REST `documents:runQuery` endpoint returns a bare JSON array
 * of `{ document, readTime }` items. Older/alternative proxies wrap it as
 * `{ documents: [...] }` (possibly nested per document chain) - normalize both.
 */
function normalizeRunQueryResponse(raw: unknown): RunQueryDocument[] {
  if (Array.isArray(raw)) return raw as RunQueryDocument[];

  if (raw && typeof raw === "object") {
    const documents = (raw as { documents?: unknown }).documents;
    if (Array.isArray(documents)) {
      const items: RunQueryDocument[] = [];
      for (const entry of documents) {
        items.push(Array.isArray(entry) ? entry[0] : entry);
      }
      return items;
    }
  }

  return [];
}

/**
 * Fallback lookup used when the `telegramAccounts` index has no entry yet
 * (e.g. Telegram was linked before the login feature existed). Uses a
 * collection-group query over the users' `integrations` subcollections and
 * matches the username case-insensitively, then builds the index so later
 * logins are fast.
 */
async function findAccountsByUsernameFallback(
  username: string,
): Promise<TelegramLinkedAccount[]> {
  const raw = await firestoreRunQuery<unknown>({
    structuredQuery: {
      from: [{ collectionId: "integrations", allDescendants: true }],
      limit: 500,
    },
  });

  const found: TelegramLinkedAccount[] = [];
  for (const item of normalizeRunQueryResponse(raw)) {
    const docName = item.document?.name ?? "";
    if (!docName.endsWith("/integrations/telegram")) continue;

    const match = docName.match(
      /\/documents\/users\/([^/]+)\/integrations\/telegram$/,
    );
    if (!match) continue;

    const fields = fromFirestoreFields(item.document?.fields ?? {});
    const docUsername = normalizeTelegramUsername(String(fields.username ?? ""));
    if (docUsername !== username) continue;

    found.push({
      userId: match[1],
      chatId: String(fields.chatId ?? ""),
      displayName: String(fields.displayName ?? ""),
      connectedAt: String(fields.connectedAt ?? ""),
    });
  }

  return found;
}

/**
 * Reads the `telegramAccounts/{username}` index document. The document holds
 * every SkyWatch account linked to that Telegram username plus (optionally)
 * the token of the currently pending OTP request.
 */
async function readAccountsDocument(
  username: string,
): Promise<{ accounts: TelegramLinkedAccount[]; pendingOtpToken: string }> {
  let document: FirestoreDocument;
  try {
    document = await firestoreRequest<FirestoreDocument>(
      `telegramAccounts/${username}`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("NOT_FOUND") || message.includes('"code": 404')) {
      // Index entry missing - this happens for accounts that linked their
      // Telegram before the login feature existed. Find the link directly in
      // Firestore and lazily build the index so it works straight away.
      try {
        const fallback = await findAccountsByUsernameFallback(username);
        if (fallback.length > 0) {
          await writeAccountsIndex(username, fallback);
          return { accounts: fallback, pendingOtpToken: "" };
        }
      } catch {
        // Fallback failed too; fall through to the standard error below.
      }

      throw new TelegramAuthError(
        `No SkyWatch account is linked to @${username} yet. Link your Telegram from the Flight Alerts page first.`,
        404,
      );
    }
    throw error;
  }

  const data = fromFirestoreFields(document.fields);
  const pendingOtpToken = String(data.pendingOtpToken ?? "");
  const rawAccounts = Array.isArray(data.accounts) ? data.accounts : [];
  let accounts = rawAccounts
    .filter(
      (account): account is TelegramLinkedAccount =>
        typeof account === "object" && account !== null,
    )
    .filter((account) => Boolean(account.userId));

  // Self-heal: if the index document exists but its `accounts` list was
  // cleared (e.g. by a partial PATCH bug that replaced the whole document),
  // rebuild it from the live integrations and repair the stored document.
  if (accounts.length === 0) {
    try {
      const fallback = await findAccountsByUsernameFallback(username);
      if (fallback.length > 0) {
        await writeAccountsIndex(username, fallback, pendingOtpToken);
        return { accounts: fallback, pendingOtpToken };
      }
    } catch {
      // Fallback failed too; report the standard error below.
    }
  }

  return {
    accounts,
    pendingOtpToken,
  };
}

export async function getTelegramAccounts(
  username: string,
): Promise<TelegramLinkedAccount[]> {
  const normalized = normalizeTelegramUsername(username);
  if (!isValidUsername(normalized)) {
    throw new TelegramAuthError(
      "Enter a valid Telegram username (letters, numbers and underscores only).",
    );
  }
  return (await readAccountsDocument(normalized)).accounts;
}

export async function upsertTelegramAccount(
  username: string,
  account: TelegramLinkedAccount,
): Promise<void> {
  const normalized = normalizeTelegramUsername(username);
  if (!isValidUsername(normalized) || !account.userId) return;

  let existing: TelegramLinkedAccount[] = [];
  let pendingOtpToken = "";
  try {
    const document = await firestoreRequest<FirestoreDocument>(
      `telegramAccounts/${normalized}`,
    );
    const data = fromFirestoreFields(document.fields);
    if (Array.isArray(data.accounts)) {
      existing = data.accounts.filter(
        (item): item is TelegramLinkedAccount =>
          typeof item === "object" && item !== null,
      );
    }
    pendingOtpToken = String(data.pendingOtpToken ?? "");
  } catch {
    // First link for this Telegram username - create the document below.
  }

  const index = existing.findIndex((item) => item.userId === account.userId);
  if (index >= 0) {
    existing[index] = { ...existing[index], ...account };
  } else {
    existing.push(account);
  }

  // Single full write: include the pending OTP pointer so it survives the
  // PATCH (Firestore REST PATCH replaces the whole document).
  await writeAccountsIndex(normalized, existing, pendingOtpToken);
}

export async function createOtpRequest(
  username: string,
): Promise<OtpRequest> {
  const normalized = normalizeTelegramUsername(username);
  if (!isValidUsername(normalized)) {
    throw new TelegramAuthError(
      "Enter a valid Telegram username (letters, numbers and underscores only).",
    );
  }

  const { accounts, pendingOtpToken } =
    await readAccountsDocument(normalized);

  if (accounts.length === 0) {
    throw new TelegramAuthError(
      `No SkyWatch account is linked to @${normalized} yet. Link your Telegram from the Flight Alerts page first.`,
      404,
    );
  }

  // Only one outstanding OTP per Telegram username: clean up any previous one.
  if (pendingOtpToken) {
    try {
      await firestoreRequest(`telegramOtp/${pendingOtpToken}`, {
        method: "DELETE",
      });
    } catch {
      // Already gone - safe to continue.
    }
  }

  const otp = generateOtp();
  const salt = randomBytes(8).toString("hex");
  const token = randomBytes(24).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS).toISOString();

  await firestoreRequest(`telegramOtp/${token}`, {
    method: "PATCH",
    body: JSON.stringify({
      fields: toFirestoreFields({
        username: normalized,
        otpHash: hashOtp(otp, salt),
        salt,
        expiresAt,
        attempts: 0,
        verified: false,
        userIds: accounts.map((account) => account.userId),
      }),
    }),
  });

  // Point the index at the new OTP request. Full-document write so the
  // accounts list survives (Firestore REST PATCH replaces the whole doc).
  await writeAccountsIndex(normalized, accounts, token);

  if (!process.env.TELEGRAM_BOT_TOKEN) {
    throw new TelegramAuthError(
      "Telegram login is not configured yet (TELEGRAM_BOT_TOKEN missing).",
      503,
    );
  }

  const chatIds = [
    ...new Set(accounts.map((account) => account.chatId).filter(Boolean)),
  ] as string[];

  if (chatIds.length === 0) {
    throw new TelegramAuthError(
      "This Telegram account is linked but its chat is not registered. Open the bot in Telegram and press Start, then try again.",
      409,
    );
  }

  let delivered = 0;
  for (const chatId of chatIds) {
    const ok = await sendTelegramMessage(
      chatId,
      `Your SkyWatch login code is: ${otp}\n\nIt expires in 10 minutes. If you did not request this code you can ignore this message.`,
    );
    if (ok) delivered += 1;
  }

  if (delivered === 0) {
    throw new TelegramAuthError(
      "We could not deliver the login code to Telegram. Start a chat with the bot and try again.",
      502,
    );
  }

  return { token, expiresAt };
}

async function readOtpDocument(token: string): Promise<Record<string, unknown>> {
  let document: FirestoreDocument;
  try {
    document = await firestoreRequest<FirestoreDocument>(`telegramOtp/${token}`);
  } catch {
    throw new TelegramAuthError(
      "This login request is invalid or has expired. Please request a new code.",
      410,
    );
  }
  return fromFirestoreFields(document.fields);
}

/** Returns the linked accounts for an already-validated OTP request. */
async function getAccountsForOtp(
  data: Record<string, unknown>,
): Promise<TelegramLinkedAccount[]> {
  const username = String(data.username ?? "");
  const userIds = Array.isArray(data.userIds)
    ? data.userIds.map(String)
    : [];

  try {
    const accounts = await getTelegramAccounts(username);
    const byUserId = new Map(
      accounts.map((account) => [account.userId, account]),
    );
    return userIds
      .map((userId) => byUserId.get(userId))
      .filter(
        (account): account is TelegramLinkedAccount => Boolean(account),
      );
  } catch {
    // The index is missing (e.g. cleaned up); fall back to bare account ids.
    return userIds.map((userId) => ({ userId }));
  }
}

export async function verifyTelegramOtp(
  token: string,
  otp: string,
): Promise<TelegramLinkedAccount[]> {
  const data = await readOtpDocument(token);
  const expiresAt = String(data.expiresAt ?? "");

  if (!expiresAt || Date.parse(expiresAt) < Date.now()) {
    throw new TelegramAuthError(
      "This code has expired. Please request a new one.",
      410,
    );
  }

  if (data.verified === true) {
    return getAccountsForOtp(data);
  }

  const attempts = Number(data.attempts ?? 0);
  if (attempts >= MAX_OTP_ATTEMPTS) {
    throw new TelegramAuthError(
      "Too many incorrect attempts. Please request a new code.",
      429,
    );
  }

  const provided = String(otp ?? "").trim();
  const expected = String(data.otpHash ?? "");
  const salt = String(data.salt ?? "");

  if (!expected || !salt || !safeEqual(hashOtp(provided, salt), expected)) {
    // Partial PATCH would replace the doc - include all fields on retry.
    await firestoreRequest(`telegramOtp/${token}`, {
      method: "PATCH",
      body: JSON.stringify({
        fields: toFirestoreFields({
          ...data,
          attempts: attempts + 1,
        }),
      }),
    });
    throw new TelegramAuthError("Incorrect code. Please try again.", 400);
  }

  // Mark verified and grant a fresh window, then let the client pick one of the
  // linked accounts (or auto-continue when there is only one).
  await firestoreRequest(`telegramOtp/${token}`, {
    method: "PATCH",
    body: JSON.stringify({
      fields: toFirestoreFields({
        ...data,
        verified: true,
        expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(),
      }),
    }),
  });

  return getAccountsForOtp({ ...data, verified: true });
}

export async function finalizeTelegramOtp(
  token: string,
  userId: string,
): Promise<string> {
  const data = await readOtpDocument(token);

  if (data.verified !== true) {
    throw new TelegramAuthError(
      "Verify the login code before continuing.",
      400,
    );
  }

  const expiresAt = String(data.expiresAt ?? "");
  if (!expiresAt || Date.parse(expiresAt) < Date.now()) {
    throw new TelegramAuthError(
      "This login request has expired. Please request a new code.",
      410,
    );
  }

  const userIds = Array.isArray(data.userIds)
    ? data.userIds.map(String)
    : [];
  if (!userId || !userIds.includes(userId)) {
    throw new TelegramAuthError(
      "The selected account is not part of this login request.",
      403,
    );
  }

  const customToken = await mintCustomToken(userId);

  // Burn the login request so it cannot be reused.
  try {
    await firestoreRequest(`telegramOtp/${token}`, { method: "DELETE" });
  } catch {
    // Cleanup failure is non-fatal.
  }

  return customToken;
}

/**
 * Mints a Firebase Auth custom token exactly like the Admin SDK's
 * `createCustomToken` (same payload and RS256 signature). The client exchanges
 * it for an ID token using `signInWithCustomToken` from the Firebase web SDK.
 */
export async function mintCustomToken(uid: string): Promise<string> {
  const serviceAccount = readServiceAccount();
  if (!serviceAccount) {
    throw new TelegramAuthError(
      "Telegram login is unavailable because FIREBASE_SERVICE_ACCOUNT is not configured.",
      503,
    );
  }

  const iat = Math.floor(Date.now() / 1000);
  const payload = {
    aud: FIREBASE_AUDIENCE,
    iat,
    exp: iat + 3600,
    iss: serviceAccount.client_email,
    sub: serviceAccount.client_email,
    uid,
  };

  return signJwt({ alg: "RS256", typ: "JWT" }, payload, serviceAccount.private_key);
}