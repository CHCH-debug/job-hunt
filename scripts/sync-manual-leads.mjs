#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildLeadFromJobDescription } from "./lib/resume-tailor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const manualDir = path.join(rootDir, "data", "manual");
const trackerPath = path.join(rootDir, "tracker", "lead-tracker.json");

async function main() {
  const tracker = await loadTracker();
  const entries = await listManualFiles();
  const items = [...(tracker.items ?? [])];
  const now = new Date().toISOString();
  const imported = [];

  for (const filePath of entries) {
    const text = await fs.readFile(filePath, "utf8");
    const parsed = parseManualLead(text, path.basename(filePath));
    const lead = buildLeadFromJobDescription(parsed);
    const roleKey = canonicalRoleKey(lead);
    const existingIndex = items.findIndex(
      (item) =>
        item.leadId === lead.id ||
        (roleKey && canonicalRoleKey(item) === roleKey),
    );
    const existing = existingIndex >= 0 ? items[existingIndex] : null;
    const score = existing?.score ?? estimateManualScore(lead);
    const nextItem = {
      leadId: existing?.leadId ?? lead.id,
      title: lead.title,
      company: lead.company ?? null,
      score,
      priority: existing?.priority ?? priorityFromScore(score),
      status: existing?.status ?? "new",
      statusUpdatedAt: existing?.statusUpdatedAt ?? now,
      recommendedAction: existing?.recommendedAction ?? lead.recommendedAction,
      offerId: existing?.offerId ?? null,
      offerLabel: existing?.offerLabel ?? null,
      sourceSite: "manual",
      sourceLabel: existing?.sourceLabel ?? `manual:${path.basename(filePath)}`,
      listingUrl: existing?.listingUrl ?? null,
      externalUrl: existing?.externalUrl ?? null,
      packPath: existing?.packPath ?? null,
      lastSeenAt: now,
      firstSeenAt: existing?.firstSeenAt ?? now,
      rank: existing?.rank ?? items.length + 1,
      notes: existing?.notes ?? [],
      contactTarget: existing?.contactTarget ?? null,
      contactChannel: existing?.contactChannel ?? null,
      shortlistHistory: existing?.shortlistHistory ?? [],
      lastShortlistedAt: existing?.lastShortlistedAt ?? null,
      nextStep: existing?.nextStep ?? "hold",
      riskFlags: dedupe([...(existing?.riskFlags ?? []), "manual-lead"]),
    };

    if (existingIndex >= 0) {
      items[existingIndex] = nextItem;
    } else {
      items.push(nextItem);
    }

    imported.push({
      leadId: nextItem.leadId,
      title: nextItem.title,
      company: nextItem.company,
      status: nextItem.status,
      sourceLabel: nextItem.sourceLabel,
    });
  }

  tracker.generatedAt = now;
  tracker.items = items.map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
  tracker.summary = summarize(tracker.items);

  await fs.mkdir(path.dirname(trackerPath), { recursive: true });
  await fs.writeFile(trackerPath, `${JSON.stringify(tracker, null, 2)}\n`, "utf8");

  console.log(
    JSON.stringify(
      {
        trackerPath,
        importedCount: imported.length,
        imported,
      },
      null,
      2,
    ),
  );
}

async function loadTracker() {
  try {
    const raw = await fs.readFile(trackerPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return { items: [] };
  }
}

async function listManualFiles() {
  try {
    const entries = await fs.readdir(manualDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".txt"))
      .map((entry) => path.join(manualDir, entry.name))
      .sort();
  } catch {
    return [];
  }
}

function parseManualLead(text, fileName) {
  return {
    title:
      extractField(text, ["岗位", "职位", "目标岗位"]) ??
      inferTitleFromFileName(fileName),
    company:
      extractField(text, ["公司", "企业", "单位"]) ??
      inferCompanyFromFileName(fileName),
    text,
  };
}

function extractField(text, labels) {
  for (const label of labels) {
    const match = text.match(new RegExp(`^${label}[：:]\\s*(.+)$`, "m"));
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
}

function inferTitleFromFileName(fileName) {
  const stem = fileName.replace(/\.txt$/i, "");
  const parts = stem.split("-").slice(3);
  return parts[0] ?? stem;
}

function inferCompanyFromFileName(fileName) {
  const stem = fileName.replace(/\.txt$/i, "");
  const parts = stem.split("-").slice(3);
  return parts.slice(1).join("-") || null;
}

function estimateManualScore(lead) {
  const haystack = `${lead.title} ${lead.company ?? ""} ${lead.summary}`.toLowerCase();
  let score = 25;

  if (/ai|aigc|llm|agent|自动化/.test(haystack)) {
    score += 18;
  }
  if (/短剧|漫剧|编剧|制片|编导|分镜|脚本/.test(haystack)) {
    score += 18;
  }
  if (/全栈|node|typescript|python|数据/.test(haystack)) {
    score += 12;
  }
  if (/远程|remote|广州|海南|深圳/.test(haystack)) {
    score += 6;
  }

  return Math.min(score, 90);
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
    if (item.priority in counts) {
      counts[item.priority] += 1;
    }
    if (item.status in counts) {
      counts[item.status] += 1;
    }
  }

  return counts;
}

function canonicalRoleKey(lead) {
  const title = normalize(lead.title);
  const company = normalize(lead.company);

  if (!title || !company) {
    return null;
  }

  return `${title}|${company}`;
}

function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function dedupe(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

await main();
