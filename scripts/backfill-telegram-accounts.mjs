// One-time backfill: index every existing Telegram link under
// `telegramAccounts/{username}` so Telegram login works for accounts that were
// linked before the login feature existed.
//
// Also probes the Firestore REST `documents:runQuery` collection-group query
// (allDescendants), which the login flow uses as a fallback when the index is
// missing. Falls back to a paginated scan of the users collection if the
// collection-group query is not supported.
//
// Usage:  node scripts/backfill-telegram-accounts.mjs [--dry-run]
import { readFileSync } from "node:fs";
import { sign } from "node:crypto";
import { Buffer } from "node:buffer";

const envText = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
const env = parseEnv(envText);

const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const serviceAccountRaw = env.FIREBASE_SERVICE_ACCOUNT;
const dryRun = process.argv.includes("--dry-run");

if (!projectId || !serviceAccountRaw) {
  console.error(
    "Missing NEXT_PUBLIC_FIREBASE_PROJECT_ID or FIREBASE_SERVICE_ACCOUNT in .env.local",
  );
  process.exit(2);
}

const serviceAccount = parseServiceAccount(serviceAccountRaw);
const firestoreBase = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

// ------------------------------------------------------------- helpers -----

function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    out[m[1]] = m[2].trim().replace(/^["']|["']$/g, "").trim();
  }
  return out;
}

function parseServiceAccount(raw) {
  const value = raw.trim().startsWith("{")
    ? raw
    : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(value);
}

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function signJwt(header, payload, privateKey) {
  const input = `${base64url(JSON.stringify(header))}.${base64url(
    JSON.stringify(payload),
  )}`;
  const signature = sign("RSA-SHA256", Buffer.from(input), privateKey);
  return `${input}.${base64url(signature)}`;
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  const assertion = signJwt(
    { alg: "RS256", typ: "JWT" },
    {
      iss: serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    },
    serviceAccount.private_key.replace(/\\n/g, "\n"),
  );

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`OAuth token error: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

/* __PART2__ */
function isIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
}

function toFirestoreFields(input) {
  const fields = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    fields[key] = toFirestoreValue(value);
  }
  return fields;
}

function toFirestoreValue(value) {
  if (typeof value === "string") {
    return isIsoDate(value)
      ? { timestampValue: value }
      : { stringValue: value };
  }
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (typeof value === "boolean") return { booleanValue: value };
  if (value === null) return { nullValue: null };
  if (Array.isArray(value)) {
    return {
      arrayValue: { values: value.map(toFirestoreValue).filter(Boolean) },
    };
  }
  if (typeof value === "object") {
    const fields = toFirestoreFields(value);
    return Object.keys(fields).length > 0
      ? { mapValue: { fields } }
      : { mapValue: {} };
  }
  return { nullValue: null };
}

function fromFirestoreValue(value) {
  if (!value || typeof value !== "object") return null;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    return (value.arrayValue.values ?? []).map(fromFirestoreValue);
  }
  if ("mapValue" in value) {
    return fromFirestoreFields(value.mapValue.fields ?? {});
  }
  return null;
}

function fromFirestoreFields(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields ?? {})) {
    out[key] = fromFirestoreValue(value);
  }
  return out;
}

async function fsRequest(path, init = {}, accessToken) {
  const headers = new Headers(init.headers ?? {});
  headers.set("Content-Type", "application/json");
  headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${firestoreBase}/${path}`, {
    ...init,
    headers,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `${init.method ?? "GET"} ${path} -> ${response.status}: ${text.slice(
        0,
        400,
      )}`,
    );
  }
  return text ? JSON.parse(text) : null;
}

/** Runs a structured query; returns a flat array of { name, fields }. */
async function runQuery(accessToken, structuredQuery) {
  const response = await fetch(`${firestoreBase}:runQuery`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ structuredQuery }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`runQuery -> ${response.status}: ${text.slice(0, 500)}`);
  }
  const json = JSON.parse(text);
  // The REST endpoint returns a bare array of { document, readTime } items,
  // but some proxies wrap it as { documents: [...] } (possibly nested per
  // document chain). Normalize both shapes.
  let raw = Array.isArray(json) ? json : [];
  if (raw.length === 0 && Array.isArray(json.documents)) {
    for (const item of json.documents) {
      raw.push(Array.isArray(item) ? item[0] : item);
    }
  }
  const docs = [];
  for (const item of raw) {
    if (!item || !item.document) continue;
    docs.push({
      name: item.document.name ?? "",
      fields: fromFirestoreFields(item.document.fields ?? {}),
    });
  }
  return docs;
}

/* __PART3__ */
function userIdFromDocName(name) {
  const match = name.match(/\/documents\/users\/([^/]+)\/integrations\/telegram$/);
  return match ? match[1] : "";
}

async function findTelegramDocs(accessToken) {
  // Try the collection-group query first (single round trip).
  try {
    const docs = await runQuery(accessToken, {
      from: [{ collectionId: "integrations", allDescendants: true }],
      limit: 500,
    });
    console.log(
      `Collection-group query OK. ${docs.length} integration docs returned.`,
    );
    return docs.filter((doc) =>
      doc.name.endsWith("/integrations/telegram"),
    );
  } catch (error) {
    console.log(
      `Collection-group query FAILED (${error.message.slice(0, 160)}).`,
    );
  }

  // Fallback: paginate through the users collection and read each telegram doc.
  console.log("Falling back to paginated scan of the users collection...");
  const found = [];
  let pageToken = "";
  do {
    const suffix =
      "users" +
      (pageToken
        ? `?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
        : "");
    const payload = await fsRequest(suffix, {}, accessToken);
    const batch = payload.documents ?? [];
    console.log(`  user page: ${batch.length} docs`);
    for (const userDoc of batch) {
      const userId = userDoc.name.split("/").pop();
      try {
        const integration = await fsRequest(
          `users/${userId}/integrations/telegram`,
          {},
          accessToken,
        );
        if (integration?.fields) {
          found.push({
            name: integration.name,
            fields: fromFirestoreFields(integration.fields),
          });
        }
      } catch {
        // No telegram integration for this user.
      }
    }
    pageToken = payload.nextPageToken ?? "";
  } while (pageToken);
  console.log(`Scan complete. ${found.length} telegram integrations found.`);
  return found;
}

async function main() {
  const accessToken = await getAccessToken();
  console.log("Connected to project:", projectId);

  const telegramDocs = await findTelegramDocs(accessToken);
  const usable = telegramDocs.filter(
    (doc) =>
      doc.fields?.username &&
      userIdFromDocName(doc.name) &&
      /^[a-z0-9_]{1,64}$/.test(
        String(doc.fields.username).trim().toLowerCase().replace(/^@/, ""),
      ),
  );
  console.log(`Telegram integration docs to index: ${usable.length}`);

  const byUsername = new Map();
  for (const doc of usable) {
    const username = String(doc.fields.username)
      .trim()
      .toLowerCase()
      .replace(/^@/, "");
    if (!byUsername.has(username)) byUsername.set(username, []);
    byUsername.get(username).push({
      userId: userIdFromDocName(doc.name),
      chatId: String(doc.fields.chatId ?? ""),
      displayName: String(doc.fields.displayName ?? ""),
      connectedAt: String(doc.fields.connectedAt ?? ""),
    });
  }

  console.log(`\nUsernames to index: ${byUsername.size}`);
  for (const [username, accounts] of byUsername) {
    console.log(
      `  @${username}: ${accounts.length} account(s)${dryRun ? " [DRY RUN]" : ""}`,
    );
    if (dryRun) continue;

    let existing = [];
    try {
      const doc = await fsRequest(
        `telegramAccounts/${username}`,
        {},
        accessToken,
      );
      const data = fromFirestoreFields(doc.fields ?? {});
      if (Array.isArray(data.accounts)) existing = data.accounts;
    } catch {
      // First document for this username.
    }

    const merged = new Map(
      existing.map((account) => [account.userId, account]),
    );
    for (const account of accounts) {
      merged.set(account.userId, {
        ...(merged.get(account.userId) ?? {}),
        ...account,
      });
    }

    await fsRequest(
      `telegramAccounts/${username}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          fields: toFirestoreFields({
            accounts: [...merged.values()],
            updatedAt: new Date().toISOString(),
          }),
        }),
      },
      accessToken,
    );
  }

  console.log("\nDone.");
}

main().catch((error) => {
  console.error("\nBackfill failed:", error.message ?? error);
  process.exitCode = 1;
});