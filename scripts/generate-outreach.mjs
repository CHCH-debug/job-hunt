#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJsonWithFallback } from "./lib/config-utils.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const profileCandidates = [
  path.join(rootDir, "config", "profile.json"),
  path.join(rootDir, "config", "profile.example.json"),
];
const dataDir = path.join(rootDir, "data");
const outputDir = path.join(rootDir, "outreach");

const args = parseArgs(process.argv.slice(2));

async function main() {
  await fs.mkdir(outputDir, { recursive: true });

  const { data: profile } = await readJsonWithFallback(
    profileCandidates,
    "job-hunt profile config",
  );
  const inputPath = args.input ?? (await findLatestLeadFile());
  if (!inputPath) {
    throw new Error("No lead file found. Run fetch-leads first.");
  }

  const payload = JSON.parse(await fs.readFile(inputPath, "utf8"));
  const selected = payload.leads
    .filter((lead) => lead.score >= args.minScore && lead.recommendedAction !== "skip")
    .slice(0, args.top);

  const lines = [];
  lines.push(`# Outreach Drafts`);
  lines.push("");
  lines.push(`Source file: \`${path.relative(rootDir, inputPath)}\``);
  lines.push(`Generated at: \`${new Date().toISOString()}\``);
  lines.push("");

  for (const lead of selected) {
    lines.push(`## ${lead.title}`);
    lines.push("");
    lines.push(`- company: ${lead.company ?? "unknown"}`);
    lines.push(`- score: ${lead.score}`);
    lines.push(`- source: ${lead.sourceSite} / ${lead.sourceLabel ?? "unknown"}`);
    lines.push(`- listing: ${lead.listingUrl}`);
    lines.push(`- original: ${lead.externalUrl ?? "n/a"}`);
    lines.push(`- action: ${lead.recommendedAction}`);
    lines.push("");
    lines.push("```text");
    lines.push(buildMessage(lead, profile));
    lines.push("```");
    lines.push("");
  }

  const outPath =
    args.out ??
    path.join(outputDir, `${new Date().toISOString().slice(0, 10)}-outreach.md`);
  await fs.writeFile(outPath, `${lines.join("\n")}\n`, "utf8");

  console.log(
    JSON.stringify(
      {
        inputPath,
        outPath,
        selected: selected.map((lead) => ({
          title: lead.title,
          company: lead.company,
          score: lead.score,
          action: lead.recommendedAction,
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
    out: null,
    minScore: 25,
    top: 10,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input" && argv[i + 1]) {
      parsed.input = path.resolve(argv[++i]);
      continue;
    }
    if (arg === "--out" && argv[i + 1]) {
      parsed.out = path.resolve(argv[++i]);
      continue;
    }
    if (arg === "--min-score" && argv[i + 1]) {
      parsed.minScore = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--top" && argv[i + 1]) {
      parsed.top = Number.parseInt(argv[++i], 10);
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

function buildMessage(lead, profile) {
  const focus = inferFocus(lead);
  const offer = pickOffer(lead, profile);
  const company = lead.company ? `${lead.company}` : "你们";
  const role = lead.title;

  return [
    `你好，我看到${company}在处理 ${role} 相关需求。`,
    "",
    `如果你们这边现在更需要的是先把 ${focus.problem} 尽快做成可用版本，而不是先走一轮很重的外包流程，我这边更适合按小范围交付来配合。`,
    `比较适合先从一个最小范围开始，比如 ${focus.firstStep}。`,
    "",
    `我这边当前主打的是 ${offer.label}，一般可以先在 ${offer.timeframe} 内交付出 ${offer.deliverable}。`,
    "",
    "如果方便，你们可以直接把现在最急的 1-2 个问题发我，我先给一个很短的拆分和报价范围。",
  ].join("\n");
}

function inferFocus(lead) {
  const haystack = `${lead.title} ${lead.summary} ${(lead.labels ?? []).join(" ")}`.toLowerCase();

  if (/ai|llm|automation|自动化|脚本|爬虫|api|数据/i.test(haystack)) {
    return {
      problem: "数据流、流程或 AI 自动化链路",
      firstStep: "先接通一个表单、表格、通知或问答流程",
    };
  }

  if (/网站|官网|landing|web|前端|页面/i.test(haystack)) {
    return {
      problem: "官网、落地页或咨询入口",
      firstStep: "先做一个首页、表单和联系入口的可用版本",
    };
  }

  return {
    problem: "最急的交付缺口",
    firstStep: "先从一个固定范围的小模块开始",
  };
}

function pickOffer(lead, profile) {
  if (lead.offerId) {
    const matched = profile.serviceOffers.find((offer) => offer.id === lead.offerId);
    if (matched) {
      return matched;
    }
  }
  return profile.serviceOffers[0];
}

await main();
