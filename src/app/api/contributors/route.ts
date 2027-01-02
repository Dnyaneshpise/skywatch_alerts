import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REPO_OWNER = "Dnyaneshpise";
const REPO_NAME = "skywatch_alerts";
const DISPLAY_COUNT = 10;
const LIST_TTL_MS = 5 * 60 * 1000;
const AVATAR_TTL_MS = 60 * 60 * 1000;

interface GitHubContributor {
  login: string;
  avatar_url: string;
  contributions: number;
  type?: string;
}

let cachedContributors: { items: GitHubContributor[]; expiresAt: number } | null =
  null;
const avatarCache = new Map<string, { dataUri: string; expiresAt: number }>();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function shuffleAndPick<T>(items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

async function fetchContributors(): Promise<GitHubContributor[]> {
  const now = Date.now();
  if (cachedContributors && cachedContributors.expiresAt > now) {
    return cachedContributors.items;
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "skywatch-alerts-readme-contributors",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const res = await fetch(
    `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contributors?per_page=100`,
    { headers, cache: "no-store" },
  );

  if (!res.ok) {
    if (cachedContributors) return cachedContributors.items;
    throw new Error(`GitHub API returned ${res.status}`);
  }

  const data = (await res.json()) as GitHubContributor[];
  const filtered = data.filter((c) => c.type !== "Bot" && Boolean(c.login));
  cachedContributors = {
    items: filtered,
    expiresAt: now + LIST_TTL_MS,
  };
  return filtered;
}

async function fetchAvatarDataUri(avatarUrl: string): Promise<string | null> {
  const now = Date.now();
  const cached = avatarCache.get(avatarUrl);
  if (cached && cached.expiresAt > now) {
    return cached.dataUri;
  }

  try {
    const separator = avatarUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${avatarUrl}${separator}s=96`, {
      cache: "no-store",
    });
    if (!res.ok) return null;

    const contentType = res.headers.get("content-type") || "image/png";
    const buffer = Buffer.from(await res.arrayBuffer());
    const dataUri = `data:${contentType};base64,${buffer.toString("base64")}`;
    avatarCache.set(avatarUrl, {
      dataUri,
      expiresAt: now + AVATAR_TTL_MS,
    });
    return dataUri;
  } catch {
    return null;
  }
}

function buildSvg(
  picked: Array<GitHubContributor & { dataUri: string | null }>,
  totalCount: number,
): string {
  const cols = 5;
  const rows = Math.max(1, Math.ceil(picked.length / cols));
  const width = 760;
  const headerHeight = 56;
  const cellWidth = 144;
  const cellHeight = 112;
  const startX = 20;
  const startY = headerHeight + 8;
  const height = headerHeight + rows * cellHeight + 18;

  const clipPaths: string[] = [];
  const nodes: string[] = [];

  picked.forEach((contributor, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cx = startX + col * cellWidth + cellWidth / 2;
    const cy = startY + row * cellHeight + 38;
    const r = 30;
    const clipId = `avatar-clip-${index}`;
    const shortLogin =
      contributor.login.length > 14
        ? `${contributor.login.slice(0, 13)}…`
        : contributor.login;

    clipPaths.push(`<clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r}" /></clipPath>`);

    const avatarElement = contributor.dataUri
      ? `<image href="${contributor.dataUri}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice" />`
      : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#1e293b" />
         <text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#38bdf8" font-size="18" font-weight="700" font-family="system-ui, -apple-system, Segoe UI, sans-serif">${escapeXml(contributor.login.slice(0, 2).toUpperCase())}</text>`;

    nodes.push(`
      <g>
        <circle cx="${cx}" cy="${cy}" r="${r + 2.5}" fill="none" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="2" />
        ${avatarElement}
        <text x="${cx}" y="${cy + r + 20}" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="600" font-family="system-ui, -apple-system, Segoe UI, sans-serif">@${escapeXml(shortLogin)}</text>
      </g>
    `);
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Featured SkyWatch Alerts Contributors">
  <defs>
    <linearGradient id="bg-grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0b1120" />
      <stop offset="100%" stop-color="#111c33" />
    </linearGradient>
    ${clipPaths.join("\n    ")}
  </defs>
  <rect width="${width}" height="${height}" rx="14" fill="url(#bg-grad)" stroke="#1e293b" stroke-width="1.5" />
  <text x="24" y="30" fill="#f8fafc" font-size="15" font-weight="700" font-family="system-ui, -apple-system, Segoe UI, sans-serif">Featured Contributors (${picked.length} of ${totalCount} randomly picked)</text>
  <text x="${width - 24}" y="30" text-anchor="end" fill="#94a3b8" font-size="11.5" font-family="system-ui, -apple-system, Segoe UI, sans-serif">Refreshes on every page reload</text>
  <line x1="24" y1="44" x2="${width - 24}" y2="44" stroke="#1e293b" stroke-width="1" />
  ${nodes.join("\n")}
</svg>`;
}

function buildFallbackSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="96" viewBox="0 0 760 96" role="img" aria-label="SkyWatch Alerts Contributors">
  <rect width="760" height="96" rx="14" fill="#0b1120" stroke="#1e293b" stroke-width="1.5" />
  <text x="380" y="44" text-anchor="middle" fill="#f8fafc" font-size="15" font-weight="700" font-family="system-ui, -apple-system, Segoe UI, sans-serif">SkyWatch Alerts Contributors</text>
  <text x="380" y="66" text-anchor="middle" fill="#94a3b8" font-size="12" font-family="system-ui, -apple-system, Segoe UI, sans-serif">Visit github.com/${REPO_OWNER}/${REPO_NAME}/graphs/contributors to view all contributors</text>
</svg>`;
}

export async function GET() {
  try {
    const contributors = await fetchContributors();
    const picked = shuffleAndPick(contributors, DISPLAY_COUNT);
    const withAvatars = await Promise.all(
      picked.map(async (contributor) => ({
        ...contributor,
        dataUri: await fetchAvatarDataUri(contributor.avatar_url),
      })),
    );

    const svg = buildSvg(withAvatars, contributors.length);
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control":
          "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch {
    return new NextResponse(buildFallbackSvg(), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    });
  }
}
