#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createTailoredResumeArtifacts } from "./lib/resume-tailor.mjs";
import { readJsonWithFallback } from "./lib/config-utils.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const profileCandidates = [
  path.join(rootDir, "config", "profile.json"),
  path.join(rootDir, "config", "profile.example.json"),
];
const dataDir = path.join(rootDir, "data");
const trackerPath = path.join(rootDir, "tracker", "lead-tracker.json");
const outputRoot = path.join(rootDir, "packs");

const args = parseArgs(process.argv.slice(2));

async function main() {
  const { data: profile } = await readJsonWithFallback(
    profileCandidates,
    "job-hunt profile config",
  );
  const inputPath = args.input ?? (await findLatestLeadFile());
  if (!inputPath) {
    throw new Error("No lead file found. Run fetch-leads first.");
  }

  const leadPayload = JSON.parse(await fs.readFile(inputPath, "utf8"));
  const tracker = await loadTracker();
  const trackerMap = new Map((tracker.items ?? []).map((item) => [item.leadId, item]));

  let selected = leadPayload.leads.filter((lead) => lead.score >= args.minScore);
  if (args.leadId) {
    selected = leadPayload.leads.filter((lead) => lead.id === args.leadId);
    if (selected.length === 0) {
      throw new Error(`Lead not found: ${args.leadId}`);
    }
  } else {
    selected = selected.slice(0, args.top);
  }

  const dayDir = path.join(outputRoot, new Date().toISOString().slice(0, 10));
  await fs.mkdir(dayDir, { recursive: true });

  const index = [];

  for (const lead of selected) {
    const trackerItem = trackerMap.get(lead.id) ?? null;
    const safeSlug =
      slug(`${lead.title}-${lead.company ?? "unknown"}`) || slug(lead.id) || `lead-${index.length + 1}`;
    const folderName = `${String(index.length + 1).padStart(2, "0")}-${safeSlug}`;
    const folderPath = path.join(dayDir, folderName);
    const packPath = path.join(folderPath, "application-pack.md");
    await fs.mkdir(folderPath, { recursive: true });
    const resumeArtifact = await createTailoredResumeArtifacts({
      lead,
      outputDir: folderPath,
    });
    await fs.writeFile(
      packPath,
      `${renderPack(lead, trackerItem, profile, resumeArtifact)}\n`,
      "utf8",
    );

    if (trackerItem) {
      trackerItem.packPath = path.relative(rootDir, packPath);
    }

    index.push({
      leadId: lead.id,
      title: lead.title,
      company: lead.company ?? null,
      packPath,
    });
  }

  if (tracker.items) {
    tracker.generatedAt = new Date().toISOString();
    await fs.mkdir(path.dirname(trackerPath), { recursive: true });
    await fs.writeFile(trackerPath, `${JSON.stringify(tracker, null, 2)}\n`, "utf8");
  }

  console.log(
    JSON.stringify(
      {
        inputPath,
        outputRoot: dayDir,
        generated: index,
      },
      null,
      2,
    ),
  );
}

function parseArgs(argv) {
  const parsed = {
    input: null,
    minScore: 35,
    top: 5,
    leadId: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input" && argv[i + 1]) {
      parsed.input = path.resolve(argv[++i]);
      continue;
    }
    if (arg === "--min-score" && argv[i + 1]) {
      parsed.minScore = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--top" && argv[i + 1]) {
      parsed.top = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--lead" && argv[i + 1]) {
      parsed.leadId = argv[++i];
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

function renderPack(lead, trackerItem, profile, resumeArtifact) {
  const offer = pickOffer(lead, profile);
  const proof = pickProofPoints(lead, profile);
  const terms = offer.id === "maintenance" ? profile.paymentTerms.maintenance : profile.paymentTerms.default;
  const fitReasons = buildFitReasons(lead);
  const intro = buildIntro(lead, offer);
  const shortPitch = buildShortPitch(lead, offer);
  const questions = profile.qualifyingQuestions.map((question) => `- ${question}`).join("\n");
  const trust = profile.trustPositioning.map((item) => `- ${item}`).join("\n");
  const proofText = proof
    .map(
      (entry) => `### ${entry.title}\n${entry.bullets.map((line) => `- ${line}`).join("\n")}`,
    )
    .join("\n\n");
  const riskFlags = (trackerItem?.riskFlags ?? []).length
    ? (trackerItem?.riskFlags ?? []).map((flag) => `- ${flag}`).join("\n")
    : "- none";

  return [
    `# ${lead.title} / ${lead.company ?? "未知公司"}`,
    "",
    `- leadId: ${lead.id}`,
    `- score: ${lead.score}`,
    `- action: ${lead.recommendedAction}`,
    `- source: ${lead.sourceSite} / ${lead.sourceLabel ?? "unknown"}`,
    `- listing: ${lead.listingUrl}`,
    `- original: ${lead.externalUrl ?? "n/a"}`,
    `- tracker status: ${trackerItem?.status ?? "untracked"}`,
    "",
    "## 岗位摘要",
    "",
    lead.summary,
    "",
    "## 这单为什么值得联系",
    "",
    ...fitReasons.map((reason) => `- ${reason}`),
    "",
    "## 30 秒开场",
    "",
    "```text",
    intro,
    "```",
    "",
    "## 简短投递版",
    "",
    "```text",
    shortPitch,
    "```",
    "",
    "## Tailored Resume Draft",
    "",
    `- headline: ${resumeArtifact.headline}`,
    `- matched keywords: ${resumeArtifact.matchedKeywords.join(", ") || "n/a"}`,
    `- markdown: ${path.relative(rootDir, resumeArtifact.markdownPath)}`,
    `- fit notes: ${path.relative(rootDir, resumeArtifact.fitPath)}`,
    "",
    "## 可信度表达",
    "",
    trust,
    "",
    "## 可强调的能力点",
    "",
    proofText,
    "",
    "## 合作边界与付款规则",
    "",
    `- ${terms.depositRule}`,
    `- ${terms.changeRule}`,
    `- ${terms.handoffRule}`,
    `- ${terms.cadenceRule.trim()}`,
    "",
    "## 先问对方的 3 个问题",
    "",
    questions,
    "",
    "## 风险标记",
    "",
    riskFlags,
  ].join("\n");
}

function pickOffer(lead, profile) {
  return (
    profile.serviceOffers.find((offer) => offer.id === lead.offerId) ??
    profile.serviceOffers[0]
  );
}

function pickProofPoints(lead, profile) {
  const haystack = `${lead.title} ${lead.summary} ${(lead.labels ?? []).join(" ")}`.toLowerCase();
  const matched = profile.proofPoints.filter((point) =>
    point.keywords.some((keyword) => haystack.includes(String(keyword).toLowerCase())),
  );
  return matched.length > 0 ? matched : profile.proofPoints.slice(0, 2);
}

function buildFitReasons(lead) {
  const reasons = [];
  if (lead.score >= 50) {
    reasons.push("当前分数高，适合优先处理。");
  }
  if (lead.externalUrl) {
    reasons.push("有原始链接，后续可直接进原帖确认和联系。");
  } else {
    reasons.push("原始链接暂时缺失，先用列表页信息做初步接触。");
  }
  if (/外包/.test(lead.summary)) {
    reasons.push("岗位处在外包语境里，反而适合先切入固定范围的小模块。");
  }
  if (/AI|LLM|自动化|数据|React|Next\.js|Golang|Node\.js/i.test(lead.summary)) {
    reasons.push("岗位内容和 AI/开发交付高度相关，容易切成结果型合作。");
  }
  if (reasons.length === 0) {
    reasons.push("和当前的 AI coding 小交付定位有一定重合，适合试探性联系。");
  }
  return reasons;
}

function buildIntro(lead, offer) {
  const company = lead.company ?? "你们";
  return [
    `你好，我看到${company}在招 ${lead.title}。`,
    `如果你们当前更需要的是先把最急的一块尽快做成可用版本，我这边更适合按小范围交付来配合。`,
    `我这边当前主打 ${offer.label}，一般可以先在 ${offer.timeframe} 内做出 ${offer.deliverable}。`,
    "如果方便，可以直接把现在最急的 1-2 个问题发我，我先给一个很短的拆分和报价范围。",
  ].join("\n");
}

function buildShortPitch(lead, offer) {
  const company = lead.company ?? "你们";
  return [
    `你好，看到${company}这边有 ${lead.title} 相关需求。`,
    `我更适合做固定范围的小交付，不走很重的外包流程。`,
    `像这类需求，可以先从一个最小模块开始，我这边一般在 ${offer.timeframe} 内先交出 ${offer.deliverable}。`,
    "如果愿意，我可以先根据你们当前最急的问题给一个很短的实现方案。",
  ].join("\n");
}

function slug(text) {
  return String(text)
    .toLowerCase()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

await main();
