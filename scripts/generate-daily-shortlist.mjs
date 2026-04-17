#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const trackerPath = path.join(rootDir, "tracker", "lead-tracker.json");
const packsDir = path.join(rootDir, "packs");
const shareDir = process.env.JOB_HUNT_SHARE_DIR
  ? path.resolve(process.env.JOB_HUNT_SHARE_DIR)
  : path.join(rootDir, "exports");

const args = parseArgs(process.argv.slice(2));

async function main() {
  const tracker = JSON.parse(await fs.readFile(trackerPath, "utf8"));
  const today = args.date ?? new Date().toISOString().slice(0, 10);
  const eligible = (tracker.items ?? [])
    .filter((item) => isEligibleForShortlist(item, today, args.cooldownDays))
    .sort(compareCandidates);
  const fresh = eligible.filter((item) => isSameDate(item.lastSeenAt, today));
  const selected = selectShortlist(fresh, eligible, args.topFresh);
  const dailyPool = eligible.slice(0, args.dailyPool);

  if (args.markShortlisted) {
    markShortlisted(selected, today);
    tracker.generatedAt = new Date().toISOString();
    tracker.summary = summarize(tracker.items ?? []);
    await fs.writeFile(trackerPath, `${JSON.stringify(tracker, null, 2)}\n`, "utf8");
  }

  const stats = {
    eligibleCount: eligible.length,
    freshCount: fresh.length,
    selectedCount: selected.length,
    selectedFreshCount: selected.filter((item) => isSameDate(item.lastSeenAt, today)).length,
    selectedCarryoverCount: selected.filter((item) => !isSameDate(item.lastSeenAt, today)).length,
    dailyPoolCount: dailyPool.length,
    targetCount: args.topFresh,
    dailyPoolTarget: args.dailyPool,
  };

  const dayPackDir = path.join(packsDir, today);
  await fs.mkdir(dayPackDir, { recursive: true });
  await fs.mkdir(shareDir, { recursive: true });

  const markdownPath = path.join(dayPackDir, "00-今日可投清单.md");
  const textPath = path.join(shareDir, `${today}-shortlist.txt`);
  const markdown = renderMarkdown(today, selected, stats);
  const text = renderPlainText(today, selected, stats);

  await fs.writeFile(markdownPath, `${markdown}\n`, "utf8");
  await fs.writeFile(textPath, `${text}\n`, "utf8");

  console.log(
    JSON.stringify(
      {
        markdownPath,
        textPath,
        stats,
        selected: selected.map((item) => ({
          leadId: item.leadId,
          title: item.title,
          company: item.company,
          status: item.status,
          entryUrl: item.externalUrl ?? item.listingUrl ?? null,
          fitScore: shortlistPriorityScore(item),
        })),
      },
      null,
      2,
    ),
  );
}

function parseArgs(argv) {
  const parsed = {
    date: null,
    topFresh: 20,
    dailyPool: 50,
    cooldownDays: 1,
    markShortlisted: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--date" && argv[i + 1]) {
      parsed.date = argv[++i];
      continue;
    }
    if (arg === "--top-fresh" && argv[i + 1]) {
      parsed.topFresh = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--daily-pool" && argv[i + 1]) {
      parsed.dailyPool = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--cooldown-days" && argv[i + 1]) {
      parsed.cooldownDays = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--mark-shortlisted") {
      parsed.markShortlisted = true;
    }
  }

  return parsed;
}

function selectShortlist(fresh, eligible, targetCount) {
  const selected = [];
  const seen = new Set();

  for (const item of [...fresh, ...eligible]) {
    const key = item.leadId ?? item.externalUrl ?? item.listingUrl;
    if (!key || seen.has(key)) {
      continue;
    }
    selected.push(item);
    seen.add(key);
    if (selected.length >= targetCount) {
      break;
    }
  }

  return selected;
}

function isEligibleForShortlist(item, today, cooldownDays) {
  if ((item.status ?? "new") !== "new") {
    return false;
  }
  if (item.recommendedAction === "skip") {
    return false;
  }
  if (item.nextStep === "hold") {
    return false;
  }
  if (item.sourceSite === "manual") {
    return false;
  }
  if (!hasVerifiedOrigin(item)) {
    return false;
  }
  if (wasShortlistedRecently(item, today, cooldownDays)) {
    return false;
  }
  if (shortlistPriorityScore(item) <= 0) {
    return false;
  }
  return Boolean(item.externalUrl ?? item.listingUrl);
}

function hasVerifiedOrigin(item) {
  return (
    item.verifiedOrigin === true ||
    item.originStatus === "official-source" ||
    item.originStatus === "official-ats" ||
    item.originStatus === "official-company" ||
    item.originStatus === "company-email"
  );
}

function wasShortlistedRecently(item, today, cooldownDays) {
  const history = item.shortlistHistory ?? [];
  const todayMs = Date.parse(`${today}T00:00:00Z`);

  return history.some((entryDate) => {
    const parsed = Date.parse(`${entryDate}T00:00:00Z`);
    if (!Number.isFinite(parsed) || !Number.isFinite(todayMs)) {
      return false;
    }
    return todayMs - parsed < cooldownDays * 24 * 60 * 60 * 1000;
  });
}

function compareCandidates(a, b) {
  return (
    shortlistPriorityScore(b) - shortlistPriorityScore(a) ||
    (b.score ?? 0) - (a.score ?? 0) ||
    compareDatesDesc(a.lastSeenAt, b.lastSeenAt) ||
    compareDatesDesc(a.firstSeenAt, b.firstSeenAt)
  );
}

function compareDatesDesc(a, b) {
  const aTime = Date.parse(a ?? "");
  const bTime = Date.parse(b ?? "");
  if (!Number.isFinite(aTime) && !Number.isFinite(bTime)) {
    return 0;
  }
  if (!Number.isFinite(aTime)) {
    return 1;
  }
  if (!Number.isFinite(bTime)) {
    return -1;
  }
  return bTime - aTime;
}

function isSameDate(timestamp, date) {
  if (!timestamp) {
    return false;
  }
  return new Date(timestamp).toISOString().slice(0, 10) === date;
}

function markShortlisted(items, today) {
  for (const item of items) {
    const history = Array.isArray(item.shortlistHistory) ? item.shortlistHistory : [];
    if (!history.includes(today)) {
      history.push(today);
    }
    item.shortlistHistory = history;
    item.lastShortlistedAt = today;
  }
}

function renderMarkdown(today, items, stats) {
  const lines = [
    `# ${today} 今日可投清单`,
    "",
    "## 规则",
    "",
    "- 09:00 首波目标：20 条可立即投递岗位。",
    "- 全天日池目标：50 条内的可投或可复审岗位。",
    "- 紧急模式下，仍在开放且未投递的 carryover 最快可在次日重进首波，不再机械等待 7 天。",
    "- 已投、已联系、已明确不合适、或缺少入口且无法行动的岗位默认不进入首波。",
    `- 今日可投池：${stats.eligibleCount} 条；今日 fresh：${stats.freshCount} 条；首波实际推送：${stats.selectedCount} 条。`,
    "",
    "## 今日首波",
    "",
  ];

  for (const [index, item] of items.entries()) {
    lines.push(`### ${index + 1}. ${formatLeadLabel(item)}`);
    lines.push("");
    lines.push(`- 入口：${item.externalUrl ?? item.listingUrl}`);
    lines.push(`- 来源：${item.sourceSite}`);
    lines.push(`- Tracker 分数：${item.score ?? "n/a"}`);
    lines.push(`- 短名单分：${shortlistPriorityScore(item)}`);
    lines.push(`- 建议动作：${item.recommendedAction ?? "review"}`);
    lines.push(`- 备注：${buildReason(item, today)}`);
    lines.push("");
  }

  return lines.join("\n").trimEnd();
}

function renderPlainText(today, items, stats) {
  const lines = [
    `${today} 今日可投清单`,
    "",
    "规则",
    "- 09:00 首波目标：20 条可立即投递岗位。",
    "- 全天日池目标：50 条内的可投或可复审岗位。",
    "- 紧急模式下，仍在开放且未投递的 carryover 最快可在次日重进首波，不再机械等待 7 天。",
    "- 已投、已联系、已明确不合适、或缺少入口且无法行动的岗位默认不进入首波。",
    `- 今日可投池：${stats.eligibleCount} 条；今日 fresh：${stats.freshCount} 条；首波实际推送：${stats.selectedCount} 条。`,
    "",
    "今日首波",
  ];

  for (const [index, item] of items.entries()) {
    lines.push(`${index + 1}. ${formatLeadLabel(item)}`);
    lines.push(`- 入口：${item.externalUrl ?? item.listingUrl}`);
    lines.push(`- 来源：${item.sourceSite}`);
    lines.push(`- Tracker 分数：${item.score ?? "n/a"}`);
    lines.push(`- 短名单分：${shortlistPriorityScore(item)}`);
    lines.push(`- 建议动作：${item.recommendedAction ?? "review"}`);
    lines.push(`- 备注：${buildReason(item, today)}`);
  }

  return lines.join("\n").trimEnd();
}

function formatLeadLabel(item) {
  const company = item.company ? `${item.company} / ` : "";
  return `${company}${item.title}`;
}

function buildReason(item, today) {
  const reasons = [];
  const fitScore = shortlistPriorityScore(item);

  if (fitScore >= 70) {
    reasons.push("强匹配");
  } else if (fitScore >= 45) {
    reasons.push("可立即投");
  } else {
    reasons.push("扩展池可投");
  }

  if (item.sourceSite === "v2ex.com" || item.sourceSite === "yuancheng.work") {
    reasons.push("直源优先");
  }
  if (item.externalUrl) {
    reasons.push("有原始入口");
  } else if (item.listingUrl) {
    reasons.push("列表页入口");
  }
  if (!isSameDate(item.lastSeenAt, today)) {
    reasons.push("carryover 补位");
  }

  return reasons.join("，");
}

function shortlistPriorityScoreLegacy(item) {
  const haystack = `${item.title ?? ""} ${item.company ?? ""} ${item.sourceLabel ?? ""}`.toLowerCase();
  let score = 0;

  if (
    /(ai agent|agent engineer|agent|ai工作流|工作流|workflow|automation|自动化|prompt|rag|llm|aigc|ai产品经理|ai应用|python|javascript|js|node|api|爬虫|数据)/i.test(
      haystack,
    )
  ) {
    score += 55;
  }

  if (/(项目经理|项目运营|商业运营|产品经理|社媒运营|海外社媒|内容策划|内容运营|摄影|助理)/i.test(haystack)) {
    score += 28;
  }

  if (/(影视|短剧|漫剧|编剧|制片|编导|内容)/i.test(haystack)) {
    score += 22;
  }

  if (/(远程|remote|兼职|part-time|contract|freelance|灵活|顾问)/i.test(haystack)) {
    score += 12;
  }

  if (/(广州|海南|深圳)/i.test(haystack)) {
    score += 8;
  }

  if (/(\.net|java|php|angular|android|ios|react native|reactnative|ui设计|cad|客服|销售|猎头|hrbp)/i.test(haystack)) {
    score -= 65;
  }

  if (/(律师|法务|会计|财务|出纳)/i.test(haystack)) {
    score -= 90;
  }

  if (/(前端工程师|后端工程师|全栈工程师|frontend|backend|fullstack)/i.test(haystack)) {
    score -= 40;
  }

  if (/(infra|运维|架构师|gpu|cto|vp)/i.test(haystack)) {
    score -= 50;
  }

  if (/(trader|trading|forex|stock|options|securities|broker)/i.test(haystack)) {
    score -= 90;
  }

  return score;
}

function shortlistPriorityScore(item) {
  const haystack = `${item.title ?? ""} ${item.company ?? ""} ${item.sourceLabel ?? ""}`.toLowerCase();
  let score = 0;

  if (
    hasAnyPattern(haystack, [
      /\bai\b/i,
      /\bllm\b/i,
      /\baigc\b/i,
      /\brag\b/i,
      /\bagent\b/i,
      /\bworkflow\b/i,
      /\bautomation\b/i,
      /\bprompt\b/i,
      /\bpython\b/i,
      /\bjavascript\b/i,
      /\btypescript\b/i,
      /\bnode(?:\.js)?\b/i,
      /\bapi\b/i,
      /\blanggraph\b/i,
      /\bopenai\b/i,
      /\u5de5\u4f5c\u6d41/i,
      /\u81ea\u52a8\u5316/i,
      /\u6570\u636e/i,
    ])
  ) {
    score += 55;
  }

  if (
    hasAnyPattern(haystack, [
      /\bproject manager\b/i,
      /\bproject operations?\b/i,
      /\bbusiness operations?\b/i,
      /\bproduct manager\b/i,
      /\bcontent strategist\b/i,
      /\bcontent operations?\b/i,
      /\bsocial media\b/i,
      /\bassistant\b/i,
      /\u9879\u76ee/i,
      /\u8fd0\u8425/i,
      /\u4ea7\u54c1/i,
      /\u5185\u5bb9/i,
      /\u793e\u5a92/i,
      /\u52a9\u7406/i,
    ])
  ) {
    score += 28;
  }

  if (
    hasAnyPattern(haystack, [
      /\bfilm\b/i,
      /\bvideo\b/i,
      /\bmedia\b/i,
      /\bscript/i,
      /\u5f71\u89c6/i,
      /\u77ed\u5267/i,
      /\u7f16\u5267/i,
      /\u5236\u7247/i,
      /\u5185\u5bb9/i,
    ])
  ) {
    score += 22;
  }

  if (
    hasAnyPattern(haystack, [
      /\bremote\b/i,
      /\bpart-time\b/i,
      /\bcontract\b/i,
      /\bfreelance\b/i,
      /\bconsultant\b/i,
      /\u8fdc\u7a0b/i,
      /\u517c\u804c/i,
      /\u987e\u95ee/i,
    ])
  ) {
    score += 12;
  }

  if (hasAnyPattern(haystack, [/\u5e7f\u5dde/i, /\u6d77\u5357/i, /\u6df1\u5733/i])) {
    score += 8;
  }

  if (
    hasAnyPattern(haystack, [
      /\.net/i,
      /\bjava\b/i,
      /\bphp\b/i,
      /\bangular\b/i,
      /\bandroid\b/i,
      /\bios\b/i,
      /\breact\s?native\b/i,
      /\bcad\b/i,
      /\bhrbp\b/i,
      /\u5ba2\u670d/i,
      /\u9500\u552e/i,
      /\u730e\u5934/i,
    ])
  ) {
    score -= 65;
  }

  if (
    hasAnyPattern(haystack, [
      /\blawyer\b/i,
      /\blegal\b/i,
      /\baccountant\b/i,
      /\baccounting\b/i,
      /\bcontroller\b/i,
      /\bbookkeeper\b/i,
      /\btax\b/i,
      /\bfinance\b/i,
      /\u6cd5\u52a1/i,
      /\u4f1a\u8ba1/i,
      /\u8d22\u52a1/i,
      /\u51fa\u7eb3/i,
      /\u5ba1\u8ba1/i,
    ])
  ) {
    score -= 90;
  }

  if (
    hasAnyPattern(haystack, [
      /\bfrontend\b/i,
      /\bbackend\b/i,
      /\bfull[\s-]?stack\b/i,
      /\u524d\u7aef/i,
      /\u540e\u7aef/i,
      /\u5168\u6808/i,
    ])
  ) {
    score -= 40;
  }

  if (
    hasAnyPattern(haystack, [
      /\binfra\b/i,
      /\bdevops\b/i,
      /\bsre\b/i,
      /\bplatform engineer\b/i,
      /\bgpu\b/i,
      /\bcto\b/i,
      /\bvp\b/i,
      /\u8fd0\u7ef4/i,
      /\u67b6\u6784\u5e08/i,
    ])
  ) {
    score -= 50;
  }

  if (
    hasAnyPattern(haystack, [
      /\btrader\b/i,
      /\btrading\b/i,
      /\bforex\b/i,
      /\bstock\b/i,
      /\boptions\b/i,
      /\bsecurities\b/i,
      /\bbroker\b/i,
    ])
  ) {
    score -= 90;
  }

  if (
    hasAnyPattern(haystack, [
      /\btherapist\b/i,
      /\bmental health\b/i,
      /\bclinical\b/i,
      /\bnurse\b/i,
      /\bmedical\b/i,
      /\bhealthcare\b/i,
    ])
  ) {
    score -= 90;
  }

  if (hasOfficialApplyUrl(item.externalUrl)) {
    score += 18;
  } else if (item.externalUrl) {
    score += 8;
  }

  if (!item.externalUrl && /@(gmail|qq|outlook|hotmail)\./i.test(haystack)) {
    score -= 30;
  }

  return score;
}

function hasAnyPattern(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

function hasOfficialApplyUrl(url) {
  if (!url) {
    return false;
  }

  try {
    const parsed = new URL(url);
    const text = `${parsed.hostname.toLowerCase()}${parsed.pathname.toLowerCase()}`;
    return /(greenhouse|ashby|lever|smartrecruiters|workdayjobs|myworkdayjobs|job-boards|icims|jobvite|teamtailor|personio|recruitee|bamboohr|linkedin\.com\/jobs\/view)/i.test(
      text,
    );
  } catch {
    return false;
  }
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

await main();
