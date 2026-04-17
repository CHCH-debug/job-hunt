#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  buildLeadFromJobDescription,
  createTailoredResumeArtifacts,
} from "./lib/resume-tailor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const resumeDir = path.join(rootDir, "resume");
const rendererPath = path.join(resumeDir, "render_resumes.py");

const args = parseArgs(process.argv.slice(2));

async function main() {
  const targets = await resolveTargets(args);
  if (targets.length === 0) {
    throw new Error("No target job found. Use --lead or --job-file.");
  }

  const baseDir =
    args.outDir ??
    path.join(resumeDir, "tailored", new Date().toISOString().slice(0, 10));
  await fs.mkdir(baseDir, { recursive: true });

  const results = [];

  for (const [index, lead] of targets.entries()) {
    const folderName = `${String(index + 1).padStart(2, "0")}-${slug(
      `${lead.title}-${lead.company ?? lead.id}`,
    )}`;
    const outputDir = path.join(baseDir, folderName);
    const artifact = await createTailoredResumeArtifacts({
      lead,
      outputDir,
      trackId: args.track,
    });

    results.push({
      leadId: lead.id,
      title: lead.title,
      company: lead.company ?? null,
      outputDir,
      ...artifact,
    });
  }

  if (args.render) {
    await renderMarkdowns(results.map((result) => result.markdownPath));
  }

  console.log(
    JSON.stringify(
      {
        baseDir,
        generated: results,
      },
      null,
      2,
    ),
  );
}

function parseArgs(argv) {
  const parsed = {
    input: null,
    leadIds: [],
    top: 3,
    minScore: 35,
    jobFile: null,
    jobTitle: null,
    company: null,
    outDir: null,
    track: null,
    render: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input" && argv[i + 1]) {
      parsed.input = path.resolve(argv[++i]);
      continue;
    }
    if (arg === "--lead" && argv[i + 1]) {
      parsed.leadIds.push(argv[++i]);
      continue;
    }
    if (arg === "--top" && argv[i + 1]) {
      parsed.top = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--min-score" && argv[i + 1]) {
      parsed.minScore = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--job-file" && argv[i + 1]) {
      parsed.jobFile = path.resolve(argv[++i]);
      continue;
    }
    if (arg === "--job-title" && argv[i + 1]) {
      parsed.jobTitle = argv[++i];
      continue;
    }
    if (arg === "--company" && argv[i + 1]) {
      parsed.company = argv[++i];
      continue;
    }
    if (arg === "--out-dir" && argv[i + 1]) {
      parsed.outDir = path.resolve(argv[++i]);
      continue;
    }
    if (arg === "--track" && argv[i + 1]) {
      parsed.track = argv[++i];
      continue;
    }
    if (arg === "--render") {
      parsed.render = true;
    }
  }

  return parsed;
}

async function resolveTargets(parsed) {
  if (parsed.jobFile) {
    const text = await fs.readFile(parsed.jobFile, "utf8");
    return [
      buildLeadFromJobDescription({
        title: parsed.jobTitle,
        company: parsed.company,
        text,
      }),
    ];
  }

  const inputPath = parsed.input ?? (await findLatestLeadFile());
  if (!inputPath) {
    throw new Error("No lead file found. Run fetch-leads first.");
  }

  const payload = JSON.parse(await fs.readFile(inputPath, "utf8"));
  if ((parsed.leadIds ?? []).length > 0) {
    const leadMap = new Map(payload.leads.map((lead) => [lead.id, lead]));
    const selected = parsed.leadIds
      .map((leadId) => leadMap.get(leadId))
      .filter(Boolean);

    if (selected.length === 0) {
      throw new Error(`No matching lead found in ${inputPath}`);
    }

    return selected;
  }

  return payload.leads
    .filter((lead) => (lead.score ?? 0) >= parsed.minScore)
    .slice(0, parsed.top);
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

async function renderMarkdowns(markdownPaths) {
  const commands = [
    {
      command: "python",
      args: [rendererPath, ...markdownPaths],
    },
    {
      command: "py",
      args: ["-3", rendererPath, ...markdownPaths],
    },
  ];

  let lastError = null;

  for (const candidate of commands) {
    try {
      await runCommand(candidate.command, candidate.args);
      return;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error("Unable to render tailored resumes.");
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: rootDir,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderr = "";

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(stderr || `${command} exited with code ${code}`));
    });
  });
}

function slug(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

await main();
