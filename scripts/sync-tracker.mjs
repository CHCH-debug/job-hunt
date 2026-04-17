#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const trackerDir = path.join(rootDir, "tracker");
const trackerPath = path.join(trackerDir, "lead-tracker.json");
const TERMINAL_STATUSES = new Set(["won", "lost"]);
const CARRYOVER_WINDOW_DAYS = 7;

const args = parseArgs(process.argv.slice(2));

async function main() {
  await fs.mkdir(trackerDir, { recursive: true });

  const inputPath = args.input ?? (await findLatestLeadFile());
  if (!inputPath) {
    throw new Error("No lead file found. Run fetch-leads first.");
  }

  const payload = JSON.parse(await fs.readFile(inputPath, "utf8"));
  const tracker = await loadTracker();
  const existingMap = new Map(tracker.items.map((item) => [item.leadId, item]));
  const existingByUrl = new Map();
  const existingByRole = new Map();
  const matchedLeadIds = new Set();
  const matchedUrlKeys = new Set();
  const matchedRoleKeys = new Set();

  for (const item of tracker.items) {
    const urlKey = canonicalLeadUrl(item);
    if (urlKey && !existingByUrl.has(urlKey)) {
      existingByUrl.set(urlKey, item);
    }

    const roleKey = canonicalRoleKey(item);
    if (roleKey && !existingByRole.has(roleKey)) {
      existingByRole.set(roleKey, item);
    }
  }

  const items = payload.leads.map((lead, index) => {
    const urlKey = canonicalLeadUrl(lead);
    const roleKey = canonicalRoleKey(lead);
    const existing =
      existingMap.get(lead.id) ??
      existingByUrl.get(urlKey) ??
      existingByRole.get(roleKey);
    const now = new Date().toISOString();
    const priority = priorityFromScore(lead.score);

    if (existing?.leadId) {
      matchedLeadIds.add(existing.leadId);
    }
    if (urlKey) {
      matchedUrlKeys.add(urlKey);
    }
    if (roleKey) {
      matchedRoleKeys.add(roleKey);
    }

    return {
      leadId: lead.id,
      title: lead.title,
      company: lead.company ?? null,
      score: lead.score,
      priority,
      status: existing?.status ?? "new",
      statusUpdatedAt: existing?.statusUpdatedAt ?? now,
      recommendedAction: lead.recommendedAction,
      offerId: lead.offerId ?? null,
      offerLabel: lead.offerLabel ?? null,
      sourceSite: lead.sourceSite,
      sourceLabel: lead.sourceLabel ?? null,
      sourceKind: lead.sourceKind ?? existing?.sourceKind ?? null,
      originStatus: lead.originStatus ?? existing?.originStatus ?? null,
      verifiedOrigin: lead.verifiedOrigin ?? existing?.verifiedOrigin ?? false,
      isOfficialApply: lead.isOfficialApply ?? existing?.isOfficialApply ?? false,
      listingUrl: lead.listingUrl,
      externalUrl: lead.externalUrl ?? null,
      packPath: existing?.packPath ?? null,
      lastSeenAt: now,
      firstSeenAt: existing?.firstSeenAt ?? now,
      rank: index + 1,
      notes: existing?.notes ?? [],
      contactTarget: existing?.contactTarget ?? null,
      contactChannel: existing?.contactChannel ?? null,
      shortlistHistory: existing?.shortlistHistory ?? [],
      lastShortlistedAt: existing?.lastShortlistedAt ?? null,
      nextStep:
        existing?.nextStep ??
        defaultNextStep(lead.recommendedAction, priority),
      riskFlags: collectRiskFlags(lead),
    };
  });

  const carryoverItems = tracker.items
    .filter((item) =>
      shouldCarryForwardExisting(item, {
        matchedLeadIds,
        matchedUrlKeys,
        matchedRoleKeys,
      }),
    )
    .map((item, index) => ({
      ...item,
      rank: items.length + index + 1,
    }));

  const allItems = [...items, ...carryoverItems];

  const nextTracker = {
    generatedAt: new Date().toISOString(),
    sourceFile: path.relative(rootDir, inputPath),
    summary: summarize(allItems),
    items: allItems,
  };

  await fs.writeFile(trackerPath, `${JSON.stringify(nextTracker, null, 2)}\n`, "utf8");

  console.log(
    JSON.stringify(
      {
        trackerPath,
        sourceFile: nextTracker.sourceFile,
        summary: nextTracker.summary,
        top: items.slice(0, 5).map((item) => ({
          leadId: item.leadId,
          title: item.title,
          company: item.company,
          status: item.status,
          nextStep: item.nextStep,
        })),
      },
      null,
      2,
    ),
  );
}

function parseArgs(argv) {
  const parsed = {
    input: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--input" && argv[i + 1]) {
      parsed.input = path.resolve(argv[++i]);
    }
  }

  return parsed;
}

async function findLatestLeadFile() {
  try {
    const entries = await fs.readdir(dataDir, { withFileTypes: true });
    const files = entries
      .filter(
        (entry) =>
          entry.isFile() && /^\d{4}-\d{2}-\d{2}-leads\.json$/.test(entry.name),
      )
      .map((entry) => path.join(dataDir, entry.name))
      .sort()
      .reverse();
    return files[0] ?? null;
  } catch {
    return null;
  }
}

async function loadTracker() {
  try {
    const raw = await fs.readFile(trackerPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return { items: [] };
  }
}

function defaultNextStep(action, priority) {
  if (priority === "hot") {
    return action === "direct-outreach" ? "today-send-message" : "today-build-tailored-pitch";
  }
  if (priority === "warm") {
    return "review-and-queue";
  }
  return "hold";
}

function priorityFromScore(score) {
  if (score >= 50) {
    return "hot";
  }
  if (score >= 30) {
    return "warm";
  }
  return "cold";
}

function collectRiskFlags(lead) {
  const text = `${lead.title} ${lead.summary} ${lead.company ?? ""}`.toLowerCase();
  const flags = [];

  if (/外包/.test(text)) {
    flags.push("outsourcing-context");
  }
  if (/猎头/.test(text)) {
    flags.push("headhunter-intermediary");
  }
  if (/待遇不明|薪资面议|待定/.test(text)) {
    flags.push("unclear-budget");
  }
  if (!lead.externalUrl) {
    flags.push("no-original-link");
  }
  if (!lead.verifiedOrigin) {
    flags.push("unverified-origin");
  }
  if (lead.enrichError) {
    flags.push("detail-fetch-limited");
  }

  return flags;
}

function summarize(items) {
  const counts = {
    total: items.length,
    hot: 0,
    warm: 0,
    cold: 0,
    new: 0,
    applied: 0,
    contacted: 0,
    replied: 0,
    negotiating: 0,
    won: 0,
    lost: 0,
  };

  for (const item of items) {
    counts[item.priority] += 1;
    if (item.status in counts) {
      counts[item.status] += 1;
    }
  }

  return counts;
}

function shouldCarryForwardExisting(
  item,
  { matchedLeadIds, matchedUrlKeys, matchedRoleKeys },
) {
  if (matchedLeadIds.has(item.leadId)) {
    return false;
  }

  const roleKey = canonicalRoleKey(item);
  if (roleKey && matchedRoleKeys.has(roleKey)) {
    return false;
  }

  const urlKey = canonicalLeadUrl(item);
  if (urlKey && matchedUrlKeys.has(urlKey)) {
    return false;
  }

  if (TERMINAL_STATUSES.has(item.status)) {
    return false;
  }

  if (item.sourceSite === "manual") {
    return true;
  }

  if (item.status && item.status !== "new") {
    return isWithinCarryoverWindow(
      item.statusUpdatedAt ?? item.lastSeenAt ?? item.firstSeenAt,
    );
  }

  if ((item.shortlistHistory?.length ?? 0) > 0) {
    return isWithinCarryoverWindow(
      item.lastShortlistedAt ?? item.lastSeenAt ?? item.firstSeenAt,
    );
  }

  if (item.packPath || (item.notes?.length ?? 0) > 0) {
    return isWithinCarryoverWindow(item.lastSeenAt ?? item.firstSeenAt);
  }

  return false;
}

function isWithinCarryoverWindow(timestamp) {
  if (!timestamp) {
    return false;
  }

  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) {
    return false;
  }

  return Date.now() - parsed <= CARRYOVER_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

function canonicalRoleKey(lead) {
  const title = normalize(lead.title);
  const company = normalize(lead.company);

  if (!title || !company) {
    return null;
  }

  return `${title}|${company}`;
}

function canonicalLeadUrl(lead) {
  return normalizeUrl(lead.externalUrl) ?? normalizeUrl(lead.listingUrl);
}

function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeUrl(url) {
  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(String(url));
    const normalizedPath =
      parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, "") : parsed.pathname;
    parsed.hash = "";
    parsed.searchParams.sort();
    parsed.pathname = normalizedPath;
    return parsed.toString();
  } catch {
    return null;
  }
}

await main();
