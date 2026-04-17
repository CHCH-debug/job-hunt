#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ATS_HOST_HINTS,
  classifyLeadOrigin,
  isOfficialApplyUrl,
  isVerifiedOriginStatus,
} from "./lib/origin-utils.mjs";
import { readJsonWithFallback } from "./lib/config-utils.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const profileCandidates = [
  path.join(rootDir, "config", "profile.json"),
  path.join(rootDir, "config", "profile.example.json"),
];
const outputDir = path.join(rootDir, "data");
const SOURCE_PREFERENCE = {
  "gitlab.com": 70,
  "canonical.com": 69,
  "mozilla.org": 69,
  "wikimediafoundation.org": 68,
  "vercel.com": 68,
  "netlify.com": 67,
  "dropbox.com": 67,
  "reddit.com": 67,
  "x.ai": 67,
  "anthropic.com": 67,
  "scale.com": 67,
  "asana.com": 66,
  "figma.com": 66,
  "airtable.com": 66,
  "twilio.com": 65,
  "elastic.co": 65,
  "braze.com": 64,
  "duolingo.com": 64,
  "calendly.com": 63,
  "webflow.com": 66,
  "ycombinator.com": 50,
  "remote.co": 49,
  "remote.com": 48,
  "himalayas.app": 46,
  "arc.dev": 46,
  "nodesk.co": 46,
  "weworkremotely.com": 46,
  "workingnomads.com": 45,
  "reactjobsboard.com": 45,
  "themuse.com": 45,
  "justremote.co": 44,
  "jobspresso.co": 44,
  "authenticjobs.com": 44,
  "jobicy.com": 43,
  "remoterocketship.com": 43,
  "remotive.com": 42,
  "arbeitnow.com": 42,
  "remote.io": 41,
  "workew.com": 40,
  "dailyremote.com": 40,
  "v2ex.com": 40,
  "4dayweek.io": 39,
  "larajobs.com": 39,
  "remoteok.com": 38,
  "yuancheng.work": 35,
  "jobs.wordpress.net": 35,
  "dynamitejobs.com": 34,
  "realworkfromanywhere.com": 32,
  "remotegamejobs.com": 31,
  "remotecn.com": 30,
  "remote-china.top": 20,
  "remote-info.cn": 15,
};
const SOURCE_SCORE_BONUS = {
  "gitlab.com": 12,
  "canonical.com": 12,
  "mozilla.org": 12,
  "wikimediafoundation.org": 12,
  "vercel.com": 11,
  "netlify.com": 11,
  "dropbox.com": 11,
  "reddit.com": 11,
  "x.ai": 11,
  "anthropic.com": 11,
  "scale.com": 11,
  "asana.com": 10,
  "figma.com": 10,
  "airtable.com": 10,
  "twilio.com": 10,
  "elastic.co": 10,
  "braze.com": 10,
  "duolingo.com": 10,
  "calendly.com": 10,
  "webflow.com": 11,
  "ycombinator.com": 8,
  "remote.co": 8,
  "remote.com": 8,
  "himalayas.app": 7,
  "arc.dev": 7,
  "nodesk.co": 7,
  "weworkremotely.com": 7,
  "workingnomads.com": 7,
  "reactjobsboard.com": 7,
  "themuse.com": 7,
  "justremote.co": 7,
  "jobspresso.co": 7,
  "authenticjobs.com": 7,
  "jobicy.com": 6,
  "remoterocketship.com": 6,
  "remotive.com": 6,
  "arbeitnow.com": 6,
  "remote.io": 6,
  "workew.com": 6,
  "dailyremote.com": 6,
  "v2ex.com": 6,
  "4dayweek.io": 6,
  "larajobs.com": 6,
  "remoteok.com": 5,
  "yuancheng.work": 5,
  "jobs.wordpress.net": 5,
  "dynamitejobs.com": 5,
  "realworkfromanywhere.com": 5,
  "remotegamejobs.com": 5,
  "remotecn.com": 5,
  "remote-china.top": 4,
  "remote-info.cn": 4,
};
const BLOCKED_SOURCE_TOKENS = ["电鸭", "eleduck"];
const BLOCKED_EXTERNAL_HOSTS = new Set(["eleduck.com", "www.eleduck.com"]);
const SOURCE_DEFINITIONS = [
  {
    key: "remoteInfo",
    site: "remote-info.cn",
    kind: "community",
    fetch: (limit) => fetchRemoteInfoLeads(limit),
  },
  {
    key: "remoteChina",
    site: "remote-china.top",
    kind: "community",
    fetch: (limit, days) => fetchRemoteChinaLeads(limit, days),
  },
  {
    key: "v2ex",
    site: "v2ex.com",
    kind: "community",
    fetch: (limit, days) => fetchV2exLeads(limit, days),
  },
  {
    key: "yuanCheng",
    site: "yuancheng.work",
    kind: "community",
    fetch: (limit, days) => fetchYuanChengLeads(limit, days),
  },
  {
    key: "realWorkFromAnywhere",
    site: "realworkfromanywhere.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchRealWorkFromAnywhereLeads(limit, days),
  },
  {
    key: "remoteCn",
    site: "remotecn.com",
    kind: "community",
    fetch: (limit, days) => fetchRemoteCnLeads(limit, days),
  },
  {
    key: "remotive",
    site: "remotive.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemotiveLeads(limit, days),
  },
  {
    key: "jobspresso",
    site: "jobspresso.co",
    kind: "aggregator",
    fetch: (limit, days) => fetchJobspressoLeads(limit, days),
  },
  {
    key: "himalayas",
    site: "himalayas.app",
    kind: "aggregator",
    fetch: (limit, days) => fetchHimalayasLeads(limit, days),
  },
  {
    key: "yCombinator",
    site: "ycombinator.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchYCombinatorLeads(limit, days),
  },
  {
    key: "remoteOk",
    site: "remoteok.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemoteOkLeads(limit, days),
  },
  {
    key: "workingNomads",
    site: "workingnomads.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchWorkingNomadsLeads(limit, days),
  },
  {
    key: "justRemote",
    site: "justremote.co",
    kind: "aggregator",
    fetch: (limit, days) => fetchJustRemoteLeads(limit, days),
  },
  {
    key: "dailyRemote",
    site: "dailyremote.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchDailyRemoteLeads(limit, days),
  },
  {
    key: "dynamiteJobs",
    site: "dynamitejobs.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchDynamiteJobsLeads(limit, days),
  },
  {
    key: "remoteCo",
    site: "remote.co",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemoteCoLeads(limit, days),
  },
  {
    key: "remoteRocketship",
    site: "remoterocketship.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemoteRocketshipLeads(limit, days),
  },
  {
    key: "fourDayWeek",
    site: "4dayweek.io",
    kind: "aggregator",
    fetch: (limit, days) => fetchFourDayWeekLeads(limit, days),
  },
  {
    key: "remoteIo",
    site: "remote.io",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemoteIoLeads(limit, days),
  },
  {
    key: "arc",
    site: "arc.dev",
    kind: "aggregator",
    fetch: (limit, days) => fetchArcLeads(limit, days),
  },
  {
    key: "remoteGameJobs",
    site: "remotegamejobs.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemoteGameJobsLeads(limit, days),
  },
  {
    key: "noDesk",
    site: "nodesk.co",
    kind: "aggregator",
    fetch: (limit, days) => fetchNoDeskLeads(limit, days),
  },
  {
    key: "jobicy",
    site: "jobicy.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchJobicyLeads(limit, days),
  },
  {
    key: "workew",
    site: "workew.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchWorkewLeads(limit, days),
  },
  {
    key: "authenticJobs",
    site: "authenticjobs.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchAuthenticJobsLeads(limit, days),
  },
  {
    key: "weWorkRemotely",
    site: "weworkremotely.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchWeWorkRemotelyLeads(limit, days),
  },
  {
    key: "arbeitnow",
    site: "arbeitnow.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchArbeitnowLeads(limit, days),
  },
  {
    key: "theMuse",
    site: "themuse.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchTheMuseLeads(limit, days),
  },
  {
    key: "remoteCom",
    site: "remote.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchRemoteDotComLeads(limit, days),
  },
  {
    key: "reactJobsBoard",
    site: "reactjobsboard.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchReactJobsBoardLeads(limit, days),
  },
  {
    key: "laraJobs",
    site: "larajobs.com",
    kind: "aggregator",
    fetch: (limit, days) => fetchLaraJobsLeads(limit, days),
  },
  {
    key: "wordpressJobs",
    site: "jobs.wordpress.net",
    kind: "community",
    fetch: (limit, days) => fetchWordpressJobsLeads(limit, days),
  },
  {
    key: "gitlabOfficial",
    site: "gitlab.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "gitlab",
          sourceSite: "gitlab.com",
          sourceLabel: "GitLab Careers / Greenhouse",
          companyName: "GitLab",
        },
        limit,
        days,
      ),
  },
  {
    key: "canonicalOfficial",
    site: "canonical.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "canonical",
          sourceSite: "canonical.com",
          sourceLabel: "Canonical Careers / Greenhouse",
          companyName: "Canonical",
        },
        limit,
        days,
      ),
  },
  {
    key: "mozillaOfficial",
    site: "mozilla.org",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "mozilla",
          sourceSite: "mozilla.org",
          sourceLabel: "Mozilla Careers / Greenhouse",
          companyName: "Mozilla",
        },
        limit,
        days,
      ),
  },
  {
    key: "wikimediaOfficial",
    site: "wikimediafoundation.org",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "wikimedia",
          sourceSite: "wikimediafoundation.org",
          sourceLabel: "Wikimedia Foundation Careers / Greenhouse",
          companyName: "Wikimedia Foundation",
        },
        limit,
        days,
      ),
  },
  {
    key: "vercelOfficial",
    site: "vercel.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "vercel",
          sourceSite: "vercel.com",
          sourceLabel: "Vercel Careers / Greenhouse",
          companyName: "Vercel",
        },
        limit,
        days,
      ),
  },
  {
    key: "netlifyOfficial",
    site: "netlify.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "netlify",
          sourceSite: "netlify.com",
          sourceLabel: "Netlify Careers / Greenhouse",
          companyName: "Netlify",
        },
        limit,
        days,
      ),
  },
  {
    key: "dropboxOfficial",
    site: "dropbox.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "dropbox",
          sourceSite: "dropbox.com",
          sourceLabel: "Dropbox Careers / Greenhouse",
          companyName: "Dropbox",
        },
        limit,
        days,
      ),
  },
  {
    key: "redditOfficial",
    site: "reddit.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "reddit",
          sourceSite: "reddit.com",
          sourceLabel: "Reddit Careers / Greenhouse",
          companyName: "Reddit",
        },
        limit,
        days,
      ),
  },
  {
    key: "xaiOfficial",
    site: "x.ai",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "xai",
          sourceSite: "x.ai",
          sourceLabel: "xAI Careers / Greenhouse",
          companyName: "xAI",
        },
        limit,
        days,
      ),
  },
  {
    key: "webflowOfficial",
    site: "webflow.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "webflow",
          sourceSite: "webflow.com",
          sourceLabel: "Webflow Careers / Greenhouse",
          companyName: "Webflow",
        },
        limit,
        days,
      ),
  },
  {
    key: "anthropicOfficial",
    site: "anthropic.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "anthropic",
          sourceSite: "anthropic.com",
          sourceLabel: "Anthropic Careers / Greenhouse",
          companyName: "Anthropic",
        },
        limit,
        days,
      ),
  },
  {
    key: "scaleAiOfficial",
    site: "scale.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "scaleai",
          sourceSite: "scale.com",
          sourceLabel: "Scale AI Careers / Greenhouse",
          companyName: "Scale AI",
        },
        limit,
        days,
      ),
  },
  {
    key: "asanaOfficial",
    site: "asana.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "asana",
          sourceSite: "asana.com",
          sourceLabel: "Asana Careers / Greenhouse",
          companyName: "Asana",
        },
        limit,
        days,
      ),
  },
  {
    key: "figmaOfficial",
    site: "figma.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "figma",
          sourceSite: "figma.com",
          sourceLabel: "Figma Careers / Greenhouse",
          companyName: "Figma",
        },
        limit,
        days,
      ),
  },
  {
    key: "airtableOfficial",
    site: "airtable.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "airtable",
          sourceSite: "airtable.com",
          sourceLabel: "Airtable Careers / Greenhouse",
          companyName: "Airtable",
        },
        limit,
        days,
      ),
  },
  {
    key: "twilioOfficial",
    site: "twilio.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "twilio",
          sourceSite: "twilio.com",
          sourceLabel: "Twilio Careers / Greenhouse",
          companyName: "Twilio",
        },
        limit,
        days,
      ),
  },
  {
    key: "elasticOfficial",
    site: "elastic.co",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "elastic",
          sourceSite: "elastic.co",
          sourceLabel: "Elastic Careers / Greenhouse",
          companyName: "Elastic",
        },
        limit,
        days,
      ),
  },
  {
    key: "brazeOfficial",
    site: "braze.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "braze",
          sourceSite: "braze.com",
          sourceLabel: "Braze Careers / Greenhouse",
          companyName: "Braze",
        },
        limit,
        days,
      ),
  },
  {
    key: "duolingoOfficial",
    site: "duolingo.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "duolingo",
          sourceSite: "duolingo.com",
          sourceLabel: "Duolingo Careers / Greenhouse",
          companyName: "Duolingo",
        },
        limit,
        days,
      ),
  },
  {
    key: "calendlyOfficial",
    site: "calendly.com",
    kind: "official",
    fetch: (limit, days) =>
      fetchGreenhouseBoardLeads(
        {
          boardToken: "calendly",
          sourceSite: "calendly.com",
          sourceLabel: "Calendly Careers / Greenhouse",
          companyName: "Calendly",
        },
        limit,
        days,
      ),
  },
];

const args = parseArgs(process.argv.slice(2));
const { data: profile } = await readJsonWithFallback(
  profileCandidates,
  "job-hunt profile config",
);

async function main() {
  await fs.mkdir(outputDir, { recursive: true });

  const sourceEntries = await mapLimit(SOURCE_DEFINITIONS, 4, async (source) => {
    const leadsRaw = await safeFetchSource(source.site, () =>
      source.fetch(args.limitPerSource, args.days),
    );
    const leads = filterBlockedLeads(
      leadsRaw.map((lead) => decorateLeadWithSourceMeta(lead, source)),
    ).slice(0, args.limitPerSource);
    return [source.key, leads];
  });
  const sourceResults = Object.fromEntries(sourceEntries);

  const merged = dedupeLeads(
    SOURCE_DEFINITIONS.flatMap((source) => sourceResults[source.key] ?? []),
  )
    .map((lead) => scoreLead(lead, profile))
    .sort((a, b) => b.score - a.score || compareDatesDesc(a.postedAt, b.postedAt));

  const runAt = new Date().toISOString();
  const result = {
    generatedAt: runAt,
    sourceCount: Object.fromEntries([
      ...SOURCE_DEFINITIONS.map((source) => [
        source.key,
        (sourceResults[source.key] ?? []).length,
      ]),
      ["merged", merged.length],
    ]),
    leads: merged,
  };

  const outPath =
    args.out ??
    path.join(outputDir, `${new Date().toISOString().slice(0, 10)}-leads.json`);
  await fs.writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");

  const top = merged.slice(0, Math.min(10, merged.length)).map((lead) => ({
    score: lead.score,
    title: lead.title,
    company: lead.company,
    sourceSite: lead.sourceSite,
    externalUrl: lead.externalUrl,
    action: lead.recommendedAction,
  }));

  console.log(
    JSON.stringify(
      {
        outPath,
        generatedAt: runAt,
        counts: result.sourceCount,
        top,
      },
      null,
      2,
    ),
  );
}

function decorateLeadWithSourceMeta(lead, source) {
  const sourceSite = lead.sourceSite ?? source.site;
  const sourceLabel = lead.sourceLabel ?? source.site;
  const sourceKind = lead.sourceKind ?? source.kind ?? null;
  const originStatus = classifyLeadOrigin({
    sourceKind,
    externalUrl: lead.externalUrl ?? null,
    listingUrl: lead.listingUrl ?? null,
  });

  return {
    ...lead,
    sourceSite,
    sourceLabel,
    sourceKind,
    originStatus,
    verifiedOrigin: isVerifiedOriginStatus(originStatus),
    isOfficialApply: isOfficialApplyUrl(lead.externalUrl ?? lead.listingUrl ?? null),
  };
}

function parseArgs(argv) {
  const parsed = {
    limitPerSource: 25,
    days: 4,
    out: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--limit" && argv[i + 1]) {
      parsed.limitPerSource = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--days" && argv[i + 1]) {
      parsed.days = Number.parseInt(argv[++i], 10);
      continue;
    }
    if (arg === "--out" && argv[i + 1]) {
      parsed.out = path.resolve(argv[++i]);
    }
  }

  return parsed;
}

async function safeFetchSource(sourceName, worker) {
  try {
    return await worker();
  } catch (error) {
    console.warn(`[fetch-leads] source failed: ${sourceName} :: ${error.message}`);
    return [];
  }
}

async function fetchRemoteInfoLeads(limit) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(5, Math.max(2, Math.ceil(targetPool / 30)));
  const pageUrls = Array.from({ length: pageCount }, (_, index) =>
    index === 0 ? "https://remote-info.cn/" : `https://remote-info.cn/?page=${index + 1}`,
  );
  const pageResults = await mapLimit(pageUrls, 2, (url) => fetchText(url));
  const leads = dedupeLeadArrayByKey(
    pageResults.flatMap((html) => parseRemoteInfoCards(html)),
    (lead) => lead.listingUrl,
  ).slice(0, targetPool);

  return mapLimit(leads, 2, async (lead) => {
    try {
      const detailHtml = await fetchText(lead.listingUrl);
      const externalUrl = firstMatch(
        detailHtml,
        /class="object-url"[^>]*href="([^"]+)"/i,
      );
      const company =
        firstMatch(
          detailHtml,
          /<a href="\/teams\/\d+"[^>]*class="[^"]*stretched-link[^"]*"[^>]*>([^<]+)<\/a>/i,
        ) ?? lead.company;
      const sourceLabel =
        firstMatch(detailHtml, /class="object-source">([^<]+)<\/span>/i) ??
        lead.sourceLabel;

      return {
        ...lead,
        company,
        sourceLabel,
        externalUrl: externalUrl ? absolutize(lead.listingUrl, externalUrl) : null,
      };
    } catch (error) {
      return {
        ...lead,
        enrichError: error.message,
      };
    }
  });
}

function parseRemoteInfoCards(html) {
  const matches = html.matchAll(
    /<div class="card card-link">[\s\S]*?<h5 class="card-title">([\s\S]*?)<\/h5>[\s\S]*?<a href="([^"]+)" class="stretched-link[^"]*">[\s\S]*?<small[^>]*>\s*发布:\s*([^<]+)<\/small>[\s\S]*?<small[^>]*>\s*来源:\s*([^<]+)<\/small>[\s\S]*?<p class="card-text">([\s\S]*?)<\/p>/gi,
  );

  return Array.from(matches, (match) => ({
    id: `remote-info-${slug(match[2])}`,
    sourceSite: "remote-info.cn",
    listingUrl: absolutize("https://remote-info.cn/", match[2]),
    externalUrl: null,
    title: cleanText(match[1]),
    company: null,
    sourceLabel: cleanText(match[4]),
    postedAt: null,
    postedText: cleanText(match[3]),
    summary: cleanText(match[5]),
    labels: [],
  }));
}

async function fetchRemoteChinaLeads(limit, days) {
  const homeHtml = await fetchText("https://remote-china.top/");
  const dates = Array.from(
    new Set(
      Array.from(
        homeHtml.matchAll(/\/jobs\/calendar\?date=(\d{4}-\d{2}-\d{2})/g),
        (match) => match[1],
      ),
    ),
  ).slice(0, days);

  const pageResults = await mapLimit(dates, 2, async (date) => {
    const html = await fetchText(
      `https://remote-china.top/jobs/calendar?date=${date}`,
    );
    return parseRemoteChinaCalendar(html);
  });

  const leads = pageResults.flat().slice(0, limit);

  return mapLimit(leads, 1, async (lead) => {
    try {
      const detailHtml = await fetchText(lead.listingUrl);
      const externalUrl = firstMatch(
        detailHtml,
        /<a href="([^"]+)" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">/i,
      );
      const labels = Array.from(
        detailHtml.matchAll(/class="job-label">([^<]+)<\/a>/gi),
        (match) => cleanText(match[1]),
      );

      return {
        ...lead,
        externalUrl: externalUrl ? absolutize(lead.listingUrl, externalUrl) : null,
        labels,
      };
    } catch (error) {
      return {
        ...lead,
        enrichError: error.message,
      };
    }
  });
}

function parseRemoteChinaCalendar(html) {
  const matches = html.matchAll(
    /<a href="([^"]+)" class="job-item">[\s\S]*?<h3 class="job-title">([\s\S]*?)<\/h3>[\s\S]*?<time datetime="([^"]+)">[\s\S]*?<\/time>[\s\S]*?<p class="job-description">([\s\S]*?)<\/p>[\s\S]*?<span class="job-team-name">([\s\S]*?)<\/span>[\s\S]*?<\/a>/gi,
  );

  return Array.from(matches, (match) => ({
    id: `remote-china-${slug(match[1])}`,
    sourceSite: "remote-china.top",
    listingUrl: absolutize("https://remote-china.top/", match[1]),
    externalUrl: null,
    title: cleanText(match[2]),
    company: cleanText(match[5]),
    sourceLabel: "remote-china",
    postedAt: match[3],
    postedText: match[3].slice(0, 10),
    summary: cleanText(match[4]),
    labels: [],
  }));
}

async function fetchV2exLeads(limit, days) {
  const feedText = await fetchText("https://www.v2ex.com/feed/jobs.json");
  const feed = JSON.parse(feedText);
  const cutoff = Date.now() - Math.max(1, days) * 24 * 60 * 60 * 1000;

  return (feed.items ?? [])
    .filter((item) => {
      const publishedAt = Date.parse(item.date_published ?? "");
      return Number.isFinite(publishedAt) ? publishedAt >= cutoff : true;
    })
    .slice(0, limit)
    .map((item) => {
      const summary = cleanText(item.content_text ?? item.content_html ?? "");
      const publishedAt = item.date_published ?? null;
      return {
        id: `v2ex-${slug(item.id ?? item.url ?? item.title)}`,
        sourceSite: "v2ex.com",
        listingUrl: item.url,
        externalUrl: null,
        title: cleanText(item.title),
        company: null,
        sourceLabel: "V2EX",
        postedAt: publishedAt,
        postedText: publishedAt ? publishedAt.slice(0, 10) : null,
        summary: truncate(summary, 600),
        labels: [],
      };
    });
}

async function fetchYuanChengLeads(limit, days) {
  const feedXml = await fetchText("https://www.yuancheng.work/feed/");
  const targetPool = Math.max(limit * 2, limit);

  return parseRssItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, days))
    .slice(0, targetPool)
    .map((item) => {
      const title = cleanText(item.title);
      return {
        id: `yuancheng-${slug(item.link)}`,
        sourceSite: "yuancheng.work",
        listingUrl: item.link,
        externalUrl: null,
        title,
        company: inferCompanyFromYuanChengTitle(title),
        sourceLabel: "杩滅▼.work / RSS",
        postedAt: item.pubDate ?? null,
        postedText: formatPostedText(item.pubDate ?? null),
        summary: truncate(item.description ?? "", 600),
        labels: [],
      };
    })
    .slice(0, limit);
}

function parseYuanChengCards(html) {
  const matches = html.matchAll(
    /<a class="job-title[^"]*" href="([^"]+)"[^>]*title="([^"]+)">[\s\S]*?<\/a>[\s\S]*?<div class="job-meta">([\s\S]*?)<\/div>[\s\S]*?<div class="job-company">[\s\S]*?(?:<a[^>]*>)?([^<]+)(?:<\/a>)?[\s\S]*?<div class="job-tags">([\s\S]*?)<\/div>/gi,
  );

  return Array.from(matches, (match) => {
    const title = cleanText(match[2]);
    const metaValues = Array.from(
      match[3].matchAll(/class="job-meta-value[^"]*"[^>]*>([^<]+)<\/span>/gi),
      (metaMatch) => cleanText(metaMatch[1]),
    ).filter(Boolean);
    const labels = Array.from(
      match[5].matchAll(/class="job-tag"[^>]*>([^<]+)<\/a>/gi),
      (tagMatch) => cleanText(tagMatch[1]),
    ).filter(Boolean);
    const summaryParts = [...metaValues, ...labels];
    const company = cleanText(match[4]) || inferCompanyFromTitle(title);

    return {
      id: `yuancheng-${slug(match[1])}`,
      sourceSite: "yuancheng.work",
      listingUrl: absolutize("https://yuancheng.work/", match[1]),
      externalUrl: null,
      title,
      company,
      sourceLabel: "远程.work",
      postedAt: null,
      postedText: null,
      summary: summaryParts.join(" | "),
      labels,
    };
  });
}

async function fetchRealWorkFromAnywhereLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const sitemapXml = await fetchText("https://www.realworkfromanywhere.com/sitemap.xml");
  const recentCards = parseSitemapEntries(sitemapXml)
    .filter((entry) => entry.loc.includes("/jobs/"))
    .filter((entry) => isWithinDays(entry.lastmod ?? null, Math.max(days, 21)))
    .slice(0, targetPool)
    .map((entry) => ({
      listingUrl: entry.loc,
      title: "",
      company: "",
      postedText: formatPostedText(entry.lastmod ?? null),
      region: "",
      labels: [],
      sitemapLastmod: entry.lastmod ?? null,
    }));

  const enriched = await mapLimit(recentCards, 2, async (lead) => {
    try {
      const detailHtml = await fetchText(lead.listingUrl);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      const applyUrl =
        firstMatch(
          detailHtml,
          /<a href="(https?:\/\/[^"]+)" rel="nofollow noopener" target="_blank"><button[^>]*>Apply/i,
        ) ?? null;
      const postedAt = jobPosting?.datePosted ?? lead.sitemapLastmod ?? null;

      if (postedAt && !isWithinDays(postedAt, days)) {
        return null;
      }

      return {
        id: `realworkfromanywhere-${slug(lead.listingUrl)}`,
        sourceSite: "realworkfromanywhere.com",
        listingUrl: lead.listingUrl,
        externalUrl: applyUrl,
        title: cleanText(jobPosting?.title ?? lead.title),
        company: cleanText(jobPosting?.hiringOrganization?.name ?? lead.company),
        sourceLabel: "Real Work From Anywhere",
        postedAt,
        postedText: formatPostedText(postedAt) ?? lead.postedText,
        summary: truncate(
          cleanText(jobPosting?.description ?? [lead.region, ...lead.labels].join(" | ")),
          600,
        ),
        labels: [
          lead.region,
          ...(lead.labels ?? []),
        ].filter(Boolean),
      };
    } catch (error) {
      return {
        id: `realworkfromanywhere-${slug(lead.listingUrl)}`,
        sourceSite: "realworkfromanywhere.com",
        listingUrl: lead.listingUrl,
        externalUrl: null,
        title: lead.title,
        company: lead.company,
        sourceLabel: "Real Work From Anywhere",
        postedAt: null,
        postedText: lead.postedText,
        summary: [lead.region, ...(lead.labels ?? [])].filter(Boolean).join(" | "),
        labels: [lead.region, ...(lead.labels ?? [])].filter(Boolean),
        enrichError: error.message,
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

function parseRealWorkFromAnywhereCards(html) {
  const matches = html.matchAll(
    /<li><a href="(\/jobs\/[^"]+)" class="block[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3><p[^>]*>([\s\S]*?)<\/p>[\s\S]*?<span class="hidden md:block shrink-0 text-sm whitespace-nowrap">([\s\S]*?)<\/span>[\s\S]*?<span class="truncate"><span>([\s\S]*?)<\/span><\/span>[\s\S]*?<div class="flex flex-wrap gap-2">([\s\S]*?)<\/div>[\s\S]*?<\/a><\/li>/gi,
  );
  const deduped = new Map();

  for (const match of matches) {
    const href = match[1];
    if (deduped.has(href)) {
      continue;
    }
    const labels = Array.from(
      match[6].matchAll(/<span class="badge badge-neutral border-none">([\s\S]*?)<\/span>/gi),
      (tagMatch) => cleanText(tagMatch[1]),
    ).filter(Boolean);

    deduped.set(href, {
      listingUrl: absolutize("https://www.realworkfromanywhere.com/", href),
      title: cleanText(match[2]),
      company: cleanText(match[3]),
      postedText: cleanText(match[4]),
      region: cleanText(match[5]),
      labels,
    });
  }

  return [...deduped.values()];
}

async function fetchRemoteCnLeads(limit, days) {
  const homeHtml = await fetchText("https://remotecn.com/");
  return parseRemoteCnJobs(homeHtml)
    .filter((job) => isWithinDays(job.datePosted, days))
    .slice(0, limit)
    .map((job) => {
      const labels = [
        ...(job.category ?? []),
        ...(job.tags ?? []),
        job.regionLimit,
        job.workType,
        job.sourceSite,
      ].filter(Boolean);
      const listingUrl = job.originalUrl ?? job.applyUrl ?? "https://remotecn.com/";
      const externalUrl = job.applyUrl ?? job.originalUrl ?? null;

      return {
        id: `remotecn-${job.id ?? slug(listingUrl)}`,
        sourceSite: "remotecn.com",
        listingUrl,
        externalUrl,
        title: cleanText(job.title),
        company: cleanText(job.company),
        sourceLabel: `RemoteCN/${cleanText(job.sourceSite ?? "unknown")}`,
        postedAt: job.datePosted ?? null,
        postedText: job.datePosted ? job.datePosted.slice(0, 10) : null,
        summary: truncate(cleanText(job.description ?? labels.join(" | ")), 600),
        labels,
      };
    });
}

function parseRemoteCnJobs(html) {
  const match = html.match(/\\\"initialJobs\\\":(\[[\s\S]*?\]),\\\"initialPagination\\\"/);
  if (!match) {
    return [];
  }

  try {
    const jsonText = match[1].replace(/\\\"/g, '"');
    const jobs = JSON.parse(jsonText);
    return Array.isArray(jobs) ? jobs : [];
  } catch {
    return [];
  }
}

async function fetchRemotiveLeads(limit, days) {
  const payload = JSON.parse(await fetchText("https://remotive.com/api/remote-jobs"));
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];
  const candidates = jobs
    .filter((job) => isWithinDays(job.publication_date, days))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(candidates, 2, async (job) => {
    try {
      const detailHtml = await fetchText(job.url);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      const mailtoUrl = buildMailtoUrl(
        extractEmail(jobPosting?.description ?? job.description ?? ""),
      );
      const companyUrl = normalizeExternalLink(jobPosting?.hiringOrganization?.sameAs);

      return {
        id: `remotive-${job.id ?? slug(job.url ?? job.title)}`,
        sourceSite: "remotive.com",
        listingUrl: job.url,
        externalUrl: mailtoUrl ?? companyUrl,
        title: cleanText(jobPosting?.title ?? job.title),
        company: cleanText(jobPosting?.hiringOrganization?.name ?? job.company_name),
        sourceLabel: "Remotive",
        postedAt: job.publication_date ?? jobPosting?.datePosted ?? null,
        postedText: formatPostedText(job.publication_date ?? jobPosting?.datePosted ?? null),
        summary: truncate(
          jobPosting?.description ??
            job.description ??
            [job.category, job.job_type, job.candidate_required_location]
              .filter(Boolean)
              .join(" | "),
          600,
        ),
        labels: [
          job.category,
          job.job_type,
          job.candidate_required_location,
          ...(job.tags ?? []),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch (error) {
      return {
        id: `remotive-${job.id ?? slug(job.url ?? job.title)}`,
        sourceSite: "remotive.com",
        listingUrl: job.url,
        externalUrl: null,
        title: cleanText(job.title),
        company: cleanText(job.company_name),
        sourceLabel: "Remotive",
        postedAt: job.publication_date ?? null,
        postedText: formatPostedText(job.publication_date ?? null),
        summary: truncate(
          job.description ??
            [job.category, job.job_type, job.candidate_required_location]
              .filter(Boolean)
              .join(" | "),
          600,
        ),
        labels: [
          job.category,
          job.job_type,
          job.candidate_required_location,
          ...(job.tags ?? []),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
        enrichError: error.message,
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchJobspressoLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(8, Math.max(2, Math.ceil(targetPool / 10) + 1));
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages = await mapLimit(pageNumbers, 2, async (page) => {
    const payload = JSON.parse(
      await fetchText(`https://jobspresso.co/jm-ajax/get_listings/?page=${page}`),
    );
    return parseJobspressoListings(payload.html ?? "");
  });

  const seenIds = new Set();
  const listings = [];
  for (const lead of pages.flat()) {
    if (seenIds.has(lead.id)) {
      continue;
    }
    seenIds.add(lead.id);
    listings.push(lead);
    if (listings.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(listings, 2, async (lead) => {
    try {
      const meta = JSON.parse(
        await fetchText(`https://jobspresso.co/wp-json/wp/v2/job-listings/${lead.jobspressoId}`),
      );
      const detailHtml = await fetchText(lead.listingUrl);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      if (jobPosting?.validThrough && isExpiredDate(jobPosting.validThrough)) {
        return null;
      }
      if (
        !jobPosting?.validThrough &&
        meta?.date &&
        !isWithinDays(meta.date, Math.max(days, 21))
      ) {
        return null;
      }
      const companyUrl = extractJobspressoCompanyUrl(detailHtml);
      const mailtoUrl = extractMailtoHref(detailHtml);

      return {
        ...lead,
        externalUrl: mailtoUrl ?? companyUrl,
        postedAt: meta?.date ?? jobPosting?.datePosted ?? null,
        postedText: formatPostedText(meta?.date ?? jobPosting?.datePosted ?? null),
        summary: truncate(
          jobPosting?.description ?? [lead.location, lead.jobType].filter(Boolean).join(" | "),
          600,
        ),
        labels: [lead.location, lead.jobType].filter(Boolean),
      };
    } catch (error) {
      return {
        ...lead,
        enrichError: error.message,
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

function parseJobspressoListings(html) {
  const matches = html.matchAll(
    /<li id="job_listing-(\d+)"[\s\S]*?data-title="([^"]+)"[\s\S]*?data-href="([^"]+)"[\s\S]*?<strong>([^<]+)<\/strong>[\s\S]*?<a class="google_map_link"[^>]*>([^<]+)<\/a>[\s\S]*?<li class="job_listing-type[^"]*">([^<]+)<\/li>/gi,
  );

  return Array.from(matches, (match) => ({
    id: `jobspresso-${match[1]}`,
    jobspressoId: match[1],
    sourceSite: "jobspresso.co",
    listingUrl: cleanEscapedUrl(match[3]),
    externalUrl: null,
    title: cleanText(match[2]),
    company: cleanText(match[4]),
    sourceLabel: "Jobspresso",
    postedAt: null,
    postedText: null,
    summary: [cleanText(match[5]), cleanText(match[6])].filter(Boolean).join(" | "),
    labels: [cleanText(match[5]), cleanText(match[6])].filter(Boolean),
    location: cleanText(match[5]),
    jobType: cleanText(match[6]),
  }));
}

async function fetchHimalayasLeads(limit, days) {
  const targetPool = Math.max(limit * 3, limit);
  const pageCount = Math.min(4, Math.max(2, Math.ceil(targetPool / 40)));
  const pageUrls = Array.from({ length: pageCount }, (_, index) =>
    `https://himalayas.app/jobs?page=${index + 1}`,
  );
  const candidateUrls = dedupeTextValues(
    (
      await mapLimit(pageUrls, 2, async (url) => {
        const html = await fetchText(url);
        return extractHimalayasJobUrls(html);
      })
    ).flat(),
  ).slice(0, targetPool);

  const enriched = await mapLimit(candidateUrls, 2, async (url) => {
    try {
      const detailHtml = await fetchText(url);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      if (!jobPosting?.title) {
        return null;
      }
      if (jobPosting.datePosted && !isWithinDays(jobPosting.datePosted, days)) {
        return null;
      }

      return {
        id: `himalayas-${slug(url)}`,
        sourceSite: "himalayas.app",
        listingUrl: url,
        externalUrl: normalizeExternalLink(jobPosting?.hiringOrganization?.sameAs),
        title: cleanText(jobPosting.title),
        company: cleanText(jobPosting?.hiringOrganization?.name),
        sourceLabel: "Himalayas",
        postedAt: jobPosting.datePosted ?? null,
        postedText: formatPostedText(jobPosting.datePosted ?? null),
        summary: truncate(jobPosting.description ?? "", 600),
        labels: [
          jobPosting.employmentType,
          jobPosting.jobLocationType,
          ...collectSchemaLocationNames(jobPosting),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch (error) {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

function extractHimalayasJobUrls(html) {
  const matches = html.matchAll(
    /https:\/\/himalayas\.app\/companies\/[^"\\]+\/jobs\/[^"\\]+/g,
  );
  const seen = new Set();
  const urls = [];

  for (const match of matches) {
    const cleanUrl = cleanEscapedUrl(match[0]).replace(/\?.*$/, "");
    if (!cleanUrl || seen.has(cleanUrl)) {
      continue;
    }
    seen.add(cleanUrl);
    urls.push(cleanUrl);
  }

  return urls;
}

async function fetchYCombinatorLeads(limit, days) {
  const homeHtml = await fetchText("https://www.ycombinator.com/jobs");
  const jobs = parseYCombinatorJobPostings(homeHtml)
    .filter((job) => normalize(job.location).includes("remote"))
    .filter((job) =>
      isRecentRelativeText(job.lastActive ?? job.createdAt, Math.max(days * 7, 21)),
    )
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(jobs, 2, async (job) => {
    const listingUrl = absolutize("https://www.ycombinator.com", job.url);

    try {
      const detailHtml = await fetchText(listingUrl);
      const detailJob = parseYCombinatorJobDetail(detailHtml) ?? job;
      const companyUrl = extractYCombinatorCompanyUrl(detailHtml);

      return {
        id: `ycombinator-${job.id ?? slug(job.url ?? job.title)}`,
        sourceSite: "ycombinator.com",
        listingUrl,
        externalUrl: companyUrl,
        title: cleanText(detailJob.title ?? job.title),
        company: cleanText(detailJob.companyName ?? job.companyName),
        sourceLabel: "Y Combinator / Work at a Startup",
        postedAt: null,
        postedText: cleanText(detailJob.lastActive ?? job.lastActive ?? job.createdAt ?? ""),
        summary: truncate(
          detailJob.description ??
            [
              detailJob.companyOneLiner ?? job.companyOneLiner,
              detailJob.location ?? job.location,
              ...(detailJob.skills ?? job.skills ?? []),
            ]
              .filter(Boolean)
              .join(" | "),
          600,
        ),
        labels: [
          detailJob.prettyRole ?? job.prettyRole,
          detailJob.roleSpecificType ?? job.roleSpecificType,
          detailJob.type ?? job.type,
          detailJob.location ?? job.location,
          ...(detailJob.skills ?? job.skills ?? []),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch (error) {
      return {
        id: `ycombinator-${job.id ?? slug(job.url ?? job.title)}`,
        sourceSite: "ycombinator.com",
        listingUrl,
        externalUrl: null,
        title: cleanText(job.title),
        company: cleanText(job.companyName),
        sourceLabel: "Y Combinator / Work at a Startup",
        postedAt: null,
        postedText: cleanText(job.lastActive ?? job.createdAt ?? ""),
        summary: truncate(
          [job.companyOneLiner, job.location, ...(job.skills ?? [])]
            .filter(Boolean)
            .join(" | "),
          600,
        ),
        labels: [
          job.prettyRole,
          job.roleSpecificType,
          job.type,
          job.location,
          ...(job.skills ?? []),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
        enrichError: error.message,
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

function parseYCombinatorJobPostings(html) {
  const marker = "&quot;jobPostings&quot;:[";
  const startIndex = html.indexOf(marker);
  if (startIndex < 0) {
    return [];
  }

  const arrayText = extractBalancedSegment(
    html,
    startIndex + marker.length - 1,
    "[",
    "]",
  );
  if (!arrayText) {
    return [];
  }

  try {
    const decoded = decodeHtml(arrayText);
    const jobs = JSON.parse(decoded);
    return Array.isArray(jobs) ? jobs : [];
  } catch {
    return [];
  }
}

function parseYCombinatorJobDetail(html) {
  const marker = "&quot;job&quot;:{";
  const startIndex = html.indexOf(marker);
  if (startIndex < 0) {
    return null;
  }

  const objectText = extractBalancedSegment(
    html,
    startIndex + marker.length - 1,
    "{",
    "}",
  );
  if (!objectText) {
    return null;
  }

  try {
    return JSON.parse(decodeHtml(objectText));
  } catch {
    return null;
  }
}

async function fetchRemoteOkLeads(limit, days) {
  const payload = JSON.parse(await fetchText("https://remoteok.com/api"));
  const jobs = (Array.isArray(payload) ? payload : [])
    .filter((job) => job?.id)
    .filter((job) => isWithinDays(job.date ?? null, days))
    .slice(0, Math.max(limit * 2, limit));

  return jobs.map((job) => ({
    id: `remoteok-${job.id ?? slug(job.slug ?? job.url ?? job.position)}`,
    sourceSite: "remoteok.com",
    listingUrl:
      normalizeExternalLink(job.url) ??
      `https://remoteok.com/remote-jobs/${job.slug ?? slug(job.position ?? job.id)}`,
    externalUrl: pickBestExternalUrlFromText(job.description ?? "", ["remoteok.com"]),
    title: cleanText(job.position ?? ""),
    company: cleanText(job.company ?? ""),
    sourceLabel: "Remote OK",
    postedAt: job.date ?? null,
    postedText: formatPostedText(job.date ?? null),
    summary: truncate(job.description ?? (job.tags ?? []).join(" | "), 600),
    labels: [job.location, ...(job.tags ?? [])].filter(Boolean).map((value) => cleanText(value)),
  }));
}

async function fetchWorkingNomadsLeads(limit, days) {
  const payload = JSON.parse(await fetchText("https://www.workingnomads.com/api/exposed_jobs/"));
  const candidates = (Array.isArray(payload) ? payload : [])
    .filter((job) => isWithinDays(job.pub_date ?? null, days))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(candidates, 2, async (job) => {
    try {
      const detailHtml = await fetchText(job.url);
      const externalUrl = pickBestExternalUrlFromText(detailHtml, ["workingnomads.com"]);

      return {
        id: `workingnomads-${slug(job.url ?? job.title)}`,
        sourceSite: "workingnomads.com",
        listingUrl: job.url,
        externalUrl,
        title: cleanText(job.title),
        company: inferCompanyFromWorkNomadsTitle(job.title),
        sourceLabel: "Working Nomads",
        postedAt: job.pub_date ?? null,
        postedText: formatPostedText(job.pub_date ?? null),
        summary: truncate(job.description ?? "", 600),
        labels: [
          job.category_name,
          job.location,
          ...splitCommaLabels(job.tags),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch (error) {
      return {
        id: `workingnomads-${slug(job.url ?? job.title)}`,
        sourceSite: "workingnomads.com",
        listingUrl: job.url,
        externalUrl: null,
        title: cleanText(job.title),
        company: inferCompanyFromWorkNomadsTitle(job.title),
        sourceLabel: "Working Nomads",
        postedAt: job.pub_date ?? null,
        postedText: formatPostedText(job.pub_date ?? null),
        summary: truncate(job.description ?? "", 600),
        labels: [
          job.category_name,
          job.location,
          ...splitCommaLabels(job.tags),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
        enrichError: error.message,
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchJustRemoteLeads(limit, days) {
  const homeHtml = await fetchText("https://justremote.co/remote-jobs");
  const state = parseWindowJsonState(homeHtml, "__PRELOADED_STATE__");
  const jobs = Array.isArray(state?.jobsState?.entity?.all) ? state.jobsState.entity.all : [];
  const candidates = jobs
    .map((job) => ({
      ...job,
      postedAt: parseMonthDayDate(job.date),
    }))
    .filter((job) => isWithinDays(job.postedAt ?? null, Math.max(days, 14)))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(candidates, 2, async (job) => {
    const listingUrl = absolutize("https://justremote.co/", job.href);

    try {
      const detailHtml = await fetchText(listingUrl);
      const detailState = parseWindowJsonState(detailHtml, "__PRELOADED_STATE__");
      const detail = extractJustRemoteDetail(detailState, job.href) ?? {};
      const externalUrl = pickBestExternalUrlFromText(
        `${detail.apply ?? ""}\n${detailHtml}`,
        ["justremote.co"],
      );
      const summary = [detail.about_role, detail.who_looking_for, detail.our_offer]
        .filter(Boolean)
        .join(" ");

      return {
        id: `justremote-${job.id ?? slug(job.href ?? job.title)}`,
        sourceSite: "justremote.co",
        listingUrl,
        externalUrl,
        title: cleanText(detail.title ?? job.title),
        company: cleanText(detail.company_name ?? job.company_name),
        sourceLabel: "JustRemote",
        postedAt: job.postedAt,
        postedText: formatPostedText(job.postedAt ?? null) ?? cleanText(job.date ?? ""),
        summary: truncate(summary, 600),
        labels: [
          job.category,
          job.remote_type,
          detail.job_type,
          detail.time_zone,
          ...(job.location_restrictions ?? []),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch (error) {
      return {
        id: `justremote-${job.id ?? slug(job.href ?? job.title)}`,
        sourceSite: "justremote.co",
        listingUrl,
        externalUrl: null,
        title: cleanText(job.title),
        company: cleanText(job.company_name),
        sourceLabel: "JustRemote",
        postedAt: job.postedAt,
        postedText: formatPostedText(job.postedAt ?? null) ?? cleanText(job.date ?? ""),
        summary: truncate(
          [job.remote_type, ...(job.location_restrictions ?? [])].filter(Boolean).join(" | "),
          600,
        ),
        labels: [job.category, job.remote_type, ...(job.location_restrictions ?? [])]
          .filter(Boolean)
          .map((value) => cleanText(value)),
        enrichError: error.message,
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchDailyRemoteLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(4, Math.max(2, Math.ceil(targetPool / 30)));
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1);
  const pageUrls = pageNumbers.map((page) =>
    page === 1
      ? "https://dailyremote.com/remote-software-developer-jobs"
      : `https://dailyremote.com/remote-software-developer-jobs?page=${page}`,
  );
  const listingPages = await mapLimit(pageUrls, 2, (url) => fetchText(url));
  const listingUrls = [];
  const seen = new Set();

  for (const pageHtml of listingPages) {
    for (const match of pageHtml.matchAll(/href="(\/remote-job\/[^"]+)"/g)) {
      const listingUrl = absolutize("https://dailyremote.com", match[1]);
      if (seen.has(listingUrl)) {
        continue;
      }
      seen.add(listingUrl);
      listingUrls.push(listingUrl);
      if (listingUrls.length >= targetPool) {
        break;
      }
    }
    if (listingUrls.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(listingUrls, 2, async (listingUrl) => {
    try {
      const detailHtml = await fetchText(listingUrl);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      if (!jobPosting?.title) {
        return null;
      }
      if (jobPosting.datePosted && !isWithinDays(jobPosting.datePosted, days)) {
        return null;
      }

      return {
        id: `dailyremote-${slug(listingUrl)}`,
        sourceSite: "dailyremote.com",
        listingUrl,
        externalUrl: pickBestExternalUrlFromText(
          `${decodeHtml(jobPosting.description ?? "")}\n${detailHtml}`,
          ["dailyremote.com"],
        ),
        title: cleanText(jobPosting.title),
        company: cleanText(jobPosting?.hiringOrganization?.name),
        sourceLabel: "DailyRemote",
        postedAt: jobPosting.datePosted ?? null,
        postedText: formatPostedText(jobPosting.datePosted ?? null),
        summary: truncate(jobPosting.description ?? "", 600),
        labels: [
          jobPosting.occupationalCategory,
          jobPosting.employmentType,
          jobPosting.jobLocationType,
          ...collectSchemaLocationNames(jobPosting),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch (error) {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchDynamiteJobsLeads(limit, days) {
  const sitemapXml = await fetchText("https://dynamitejobs.com/sitemap/jobs-of-category.xml");
  const candidates = parseSitemapEntries(sitemapXml)
    .filter((entry) => entry.loc.includes("/remote-job/"))
    .filter((entry) => isWithinDays(entry.lastmod ?? null, days))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(candidates, 2, async (entry) => {
    try {
      const detailHtml = await fetchText(entry.loc);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      if (!jobPosting?.title) {
        return null;
      }

      return {
        id: `dynamitejobs-${slug(entry.loc)}`,
        sourceSite: "dynamitejobs.com",
        listingUrl: entry.loc,
        externalUrl: pickBestExternalUrlFromText(detailHtml, ["dynamitejobs.com"]),
        title: cleanText(jobPosting.title),
        company: cleanText(jobPosting?.hiringOrganization?.name),
        sourceLabel: "Dynamite Jobs",
        postedAt: jobPosting.datePosted ?? entry.lastmod ?? null,
        postedText: formatPostedText(jobPosting.datePosted ?? entry.lastmod ?? null),
        summary: truncate(jobPosting.description ?? "", 600),
        labels: [
          jobPosting.occupationalCategory,
          jobPosting.employmentType,
          jobPosting.jobLocationType,
          ...collectSchemaLocationNames(jobPosting),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchRemoteCoLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(3, Math.max(2, Math.ceil(targetPool / 50)));
  const pageUrls = Array.from({ length: pageCount }, (_, index) =>
    index === 0
      ? "https://remote.co/remote-jobs/developer/"
      : `https://remote.co/remote-jobs/developer?page=${index + 1}`,
  );
  const pageResults = await mapLimit(pageUrls, 2, async (url) => {
    const html = await fetchText(url);
    const pageProps = parseNextDataPageProps(html);
    return Array.isArray(pageProps?.jobCardData?.jobs?.results)
      ? pageProps.jobCardData.jobs.results
      : [];
  });

  const seen = new Set();
  const candidates = [];
  for (const job of pageResults.flat()) {
    if (!job?.id || seen.has(job.id)) {
      continue;
    }
    seen.add(job.id);
    if (!isWithinDays(job.postedDate ?? job.createdOn ?? null, days)) {
      continue;
    }
    if (!(job.remoteOptions ?? []).some((value) => normalize(value).includes("remote"))) {
      continue;
    }
    candidates.push(job);
    if (candidates.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(candidates, 2, async (job) => {
    const listingUrl = absolutize(
      "https://remote.co/",
      `/job-details/${job.slug ?? `${job.title}-${job.id}`}`,
    );

    try {
      const detailHtml = await fetchText(listingUrl);
      const detail = parseNextDataPageProps(detailHtml)?.jobDetails ?? job;

      return {
        id: `remoteco-${job.id}`,
        sourceSite: "remote.co",
        listingUrl,
        externalUrl:
          normalizeExternalLink(detail.applyURL) ??
          normalizeExternalLink(detail?.company?.website) ??
          null,
        title: cleanText(detail.title ?? job.title),
        company: cleanText(detail?.company?.name ?? job?.company?.name),
        sourceLabel: "Remote.co",
        postedAt: detail.postedDate ?? job.postedDate ?? job.createdOn ?? null,
        postedText: formatPostedText(detail.postedDate ?? job.postedDate ?? job.createdOn ?? null),
        summary: truncate(detail.description ?? job.jobSummary ?? "", 600),
        labels: [
          ...(detail.remoteOptions ?? job.remoteOptions ?? []),
          ...(detail.jobSchedules ?? job.jobSchedules ?? []),
          ...(detail.jobTypes ?? job.jobTypes ?? []),
          ...(detail.countries ?? job.countries ?? []),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchRemoteRocketshipLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(3, Math.max(2, Math.ceil(targetPool / 20)));
  const pageUrls = Array.from({ length: pageCount }, (_, index) =>
    `https://www.remoterocketship.com/?page=${index + 1}&sort=DateAdded`,
  );
  const pageJobs = await mapLimit(pageUrls, 2, async (url) => {
    const html = await fetchText(url);
    const pageProps = parseNextDataPageProps(html);
    return Array.isArray(pageProps?.initialJobOpenings) ? pageProps.initialJobOpenings : [];
  });

  const seen = new Set();
  const candidates = [];
  for (const job of pageJobs.flat()) {
    if (!job?.id || seen.has(job.id)) {
      continue;
    }
    seen.add(job.id);
    if (!isWithinDays(job.created_at ?? null, days)) {
      continue;
    }
    candidates.push(job);
    if (candidates.length >= targetPool) {
      break;
    }
  }

  return candidates.slice(0, limit).map((job) => ({
    id: `remoterocketship-${job.id}`,
    sourceSite: "remoterocketship.com",
    listingUrl: normalizeExternalLink(job.url) ?? `https://www.remoterocketship.com/?page=1`,
    externalUrl: normalizeExternalLink(job.url) ?? normalizeExternalLink(job?.company?.homePageURL),
    title: cleanText(job.roleTitle ?? job.title ?? ""),
    company: cleanText(job?.company?.name ?? ""),
    sourceLabel: "Remote Rocketship",
    postedAt: job.created_at ?? null,
    postedText: formatPostedText(job.created_at ?? null),
    summary: truncate(
      job.jobDescriptionSummary ?? job.twoLineJobDescriptionSummary ?? "",
      600,
    ),
    labels: [
      job.locationType,
      job.employmentType,
      job.categorizedJobFunction,
      ...(job.techStack ?? []),
      ...(job.requiredLanguages ?? []),
      ...(job.locationUSStates ?? []),
    ]
      .filter(Boolean)
      .map((value) => cleanText(value)),
  }));
}

async function fetchFourDayWeekLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(3, Math.max(2, Math.ceil(targetPool / 10)));
  const pageUrls = Array.from({ length: pageCount }, (_, index) =>
    index === 0
      ? "https://4dayweek.io/remote-jobs"
      : `https://4dayweek.io/remote-jobs?page=${index + 1}`,
  );
  const pageItems = await mapLimit(pageUrls, 2, async (url) => {
    const html = await fetchText(url);
    return parseJsonLdItemListJobs(html);
  });

  const seen = new Set();
  const candidates = [];
  for (const job of pageItems.flat()) {
    const key = job?.identifier?.value ?? job?.url ?? job?.title;
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    if (!isWithinDays(job.datePosted ?? null, days)) {
      continue;
    }
    candidates.push(job);
    if (candidates.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(candidates, 2, async (job) => {
    try {
      const detailHtml = await fetchText(job.url);
      const detailJob = parseJobPostingJsonLd(detailHtml) ?? job;

      return {
        id: `4dayweek-${slug(detailJob?.identifier?.value ?? job.url ?? job.title)}`,
        sourceSite: "4dayweek.io",
        listingUrl: job.url,
        externalUrl:
          normalizeExternalLink(detailJob?.hiringOrganization?.sameAs) ??
          pickBestExternalUrlFromText(detailHtml, ["4dayweek.io"]),
        title: cleanText(detailJob.title ?? job.title),
        company: cleanText(detailJob?.hiringOrganization?.name),
        sourceLabel: "4dayweek.io",
        postedAt: detailJob.datePosted ?? job.datePosted ?? null,
        postedText: formatPostedText(detailJob.datePosted ?? job.datePosted ?? null),
        summary: truncate(detailJob.description ?? job.description ?? "", 600),
        labels: [
          detailJob.employmentType,
          detailJob.jobLocationType,
          ...collectSchemaLocationNames(detailJob),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchRemoteIoLeads(limit, days) {
  const sitemapXml = await fetchText("https://remote.io/sitemap-jobs-1.xml");
  const candidates = parseSitemapEntries(sitemapXml)
    .filter((entry) => entry.loc.includes("/remote-jobs/"))
    .filter((entry) => isWithinDays(entry.lastmod ?? null, days))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(candidates, 2, async (entry) => {
    try {
      const detailHtml = await fetchText(entry.loc);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      if (!jobPosting?.title) {
        return null;
      }

      return {
        id: `remoteio-${slug(entry.loc)}`,
        sourceSite: "remote.io",
        listingUrl: entry.loc,
        externalUrl: pickBestExternalUrlFromText(detailHtml, ["remote.io"]),
        title: cleanText(jobPosting.title),
        company: cleanText(jobPosting?.hiringOrganization?.name),
        sourceLabel: "Remote.io",
        postedAt: jobPosting.datePosted ?? entry.lastmod ?? null,
        postedText: formatPostedText(jobPosting.datePosted ?? entry.lastmod ?? null),
        summary: truncate(jobPosting.description ?? "", 600),
        labels: [
          jobPosting.employmentType,
          jobPosting.jobLocationType,
          ...collectSchemaLocationNames(jobPosting),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchArcLeads(limit, days) {
  const homeHtml = await fetchText("https://arc.dev/remote-jobs");
  const pageProps = parseNextDataPageProps(homeHtml) ?? {};
  const jobs = [
    ...(Array.isArray(pageProps.arcJobs) ? pageProps.arcJobs.map((job) => ({ ...job, kind: "internal" })) : []),
    ...(Array.isArray(pageProps.externalJobs)
      ? pageProps.externalJobs.map((job) => ({ ...job, kind: "external" }))
      : []),
  ]
    .filter((job) => isWithinDays(unixSecondsToIso(job.postedAt), days))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(jobs, 2, async (job) => {
    const listingUrl =
      job.kind === "external"
        ? `https://arc.dev/remote-jobs/j/${job.urlString}-${job.randomKey}`
        : `https://arc.dev/remote-jobs/details/${job.urlString}-${job.randomKey}`;

    try {
      const detailHtml = await fetchText(listingUrl);
      const detailProps = parseNextDataPageProps(detailHtml) ?? {};
      const detailJob = detailProps.job ?? job;

      return {
        id: `arc-${job.randomKey}`,
        sourceSite: "arc.dev",
        listingUrl,
        externalUrl:
          normalizeExternalLink(detailJob.url ?? detailJob.jobLink) ??
          normalizeExternalLink(detailProps?.company?.website) ??
          null,
        title: cleanText(detailJob.title ?? job.title),
        company: cleanText(detailJob.companyName ?? detailProps?.company?.name ?? ""),
        sourceLabel: "Arc",
        postedAt: unixSecondsToIso(detailJob.postedAt ?? detailJob.createdAt ?? job.postedAt),
        postedText: formatPostedText(
          unixSecondsToIso(detailJob.postedAt ?? detailJob.createdAt ?? job.postedAt),
        ),
        summary: truncate(detailJob.description ?? "", 600),
        labels: [
          detailJob.jobType,
          detailJob.experienceLevel,
          ...(detailJob.experienceLevels ?? []),
          ...(detailJob.requiredCountries ?? []),
          ...((detailJob.categories ?? []).map((item) => item?.name)),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchRemoteGameJobsLeads(limit, days) {
  const feedXml = await fetchText("https://remotegamejobs.com/feed.rss");
  const candidates = parseRssItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, days))
    .slice(0, Math.max(limit * 2, limit));

  const enriched = await mapLimit(candidates, 2, async (item) => {
    try {
      const detailHtml = await fetchText(item.link);
      const jobPosting = parseJobPostingJsonLd(detailHtml);

      return {
        id: `remotegamejobs-${slug(item.link)}`,
        sourceSite: "remotegamejobs.com",
        listingUrl: item.link,
        externalUrl: pickBestExternalUrlFromText(detailHtml, ["remotegamejobs.com"]),
        title: cleanText(jobPosting?.title ?? item.title),
        company: cleanText(
          typeof jobPosting?.hiringOrganization === "string"
            ? jobPosting.hiringOrganization
            : jobPosting?.hiringOrganization?.name ?? inferCompanyFromRemoteGameJobsTitle(item.title),
        ),
        sourceLabel: "Remote Game Jobs",
        postedAt: jobPosting?.datePosted ?? item.pubDate ?? null,
        postedText: formatPostedText(jobPosting?.datePosted ?? item.pubDate ?? null),
        summary: truncate(jobPosting?.description ?? item.description ?? "", 600),
        labels: [
          jobPosting?.jobLocationType,
          ...collectSchemaLocationNames(jobPosting ?? {}),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchNoDeskLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const sitemapXml = await fetchText("https://nodesk.co/sitemap.xml");
  const listingUrls = parseSitemapEntries(sitemapXml)
    .map((entry) => entry.loc)
    .filter((loc) => /^https:\/\/nodesk\.co\/remote-jobs\/[^/?#]+\/?$/i.test(loc))
    .slice(0, targetPool);

  const enriched = await mapLimit(listingUrls, 2, async (listingUrl) => {
    try {
      const detailHtml = await fetchText(listingUrl);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      const postedAt = jobPosting?.datePosted ?? null;
      if (postedAt && !isWithinDays(postedAt, Math.max(days, 21))) {
        return null;
      }

      const titleMatch = detailHtml.match(/<title>Remote\s+(.+?)\s+at\s+(.+?)\s+-\s+NoDesk/i);
      const company =
        cleanText(
          (typeof jobPosting?.hiringOrganization === "string"
            ? jobPosting.hiringOrganization
            : jobPosting?.hiringOrganization?.name) ??
            titleMatch?.[2] ??
            "",
        ) || cleanText(titleMatch?.[2] ?? "");

      return {
        id: `nodesk-${slug(listingUrl)}`,
        sourceSite: "nodesk.co",
        listingUrl,
        externalUrl: pickBestExternalUrlFromText(detailHtml, ["nodesk.co"]),
        title: cleanText(jobPosting?.title ?? titleMatch?.[1] ?? ""),
        company,
        sourceLabel: "NoDesk",
        postedAt,
        postedText: formatPostedText(postedAt),
        summary: truncate(
          jobPosting?.description ??
            firstMatch(
              detailHtml,
              /<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i,
            ) ??
            "",
          600,
        ),
        labels: [
          jobPosting?.employmentType,
          jobPosting?.jobLocationType,
          ...collectSchemaLocationNames(jobPosting ?? {}),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchJobicyLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const feedXml = await fetchText("https://jobicy.com/?feed=job_feed");
  const candidates = parseRssItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, days))
    .slice(0, targetPool);

  const enriched = await mapLimit(candidates, 2, async (item) => {
    try {
      const detailHtml = await fetchText(item.link);
      const titleMatch = detailHtml.match(/<title>Remote\s+(.+?)\s+at\s+(.+?)\s+-\s+Jobicy/i);
      const regionLabels = [...detailHtml.matchAll(/https:\/\/jobicy\.com\/job-region\/([^"\/?#]+)/gi)]
        .map((match) => cleanText(match[1].replace(/-/g, " ")));
      const categoryLabels = [...detailHtml.matchAll(/https:\/\/jobicy\.com\/categories\/([^"\/?#]+)/gi)]
        .map((match) => cleanText(match[1].replace(/-/g, " ")));
      const typeLabels = [...detailHtml.matchAll(/https:\/\/jobicy\.com\/job-type\/([^"\/?#]+)/gi)]
        .map((match) => cleanText(match[1].replace(/-/g, " ")));

      return {
        id: `jobicy-${slug(item.link)}`,
        sourceSite: "jobicy.com",
        listingUrl: item.link,
        externalUrl: null,
        title: cleanText(titleMatch?.[1] ?? item.title),
        company: cleanText(titleMatch?.[2] ?? ""),
        sourceLabel: "Jobicy",
        postedAt: item.pubDate ?? null,
        postedText: formatPostedText(item.pubDate ?? null),
        summary: truncate(item.description ?? "", 600),
        labels: dedupeTextValues([...regionLabels, ...categoryLabels, ...typeLabels]),
      };
    } catch {
      return {
        id: `jobicy-${slug(item.link)}`,
        sourceSite: "jobicy.com",
        listingUrl: item.link,
        externalUrl: null,
        title: cleanText(item.title),
        company: "",
        sourceLabel: "Jobicy",
        postedAt: item.pubDate ?? null,
        postedText: formatPostedText(item.pubDate ?? null),
        summary: truncate(item.description ?? "", 600),
        labels: [],
      };
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchWorkewLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const perPage = Math.min(50, targetPool);
  const pageCount = Math.max(1, Math.ceil(targetPool / perPage));
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1);
  const pageResults = await mapLimit(pageNumbers, 2, async (page) =>
    JSON.parse(
      await fetchText(`https://workew.com/wp-json/wp/v2/job-listings?per_page=${perPage}&page=${page}`),
    ),
  );

  const jobs = pageResults
    .flat()
    .filter((job) => isWithinDays(job.date_gmt ?? job.date ?? null, days))
    .slice(0, targetPool);

  return jobs.slice(0, limit).map((job) => ({
    id: `workew-${job.id}`,
    sourceSite: "workew.com",
    listingUrl: job.link,
    externalUrl:
      normalizeExternalLink(job?.meta?._application) ??
      normalizeExternalLink(job?.meta?._company_website) ??
      null,
    title: cleanText(job?.title?.rendered ?? ""),
    company: cleanText(job?.meta?._company_name ?? ""),
    sourceLabel: "Workew",
    postedAt: job.date_gmt ?? job.date ?? null,
    postedText: formatPostedText(job.date_gmt ?? job.date ?? null),
    summary: truncate(job?.content?.rendered ?? job?.excerpt?.rendered ?? "", 600),
    labels: [
      job?.meta?._job_location,
      job?.meta?._remote_position ? "Remote" : null,
      job?.meta?._job_salary_unit,
    ]
      .filter(Boolean)
      .map((value) => cleanText(value)),
  }));
}

async function fetchAuthenticJobsLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const feedXml = await fetchText("https://authenticjobs.com/?feed=job_feed");
  const candidates = parseRssItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, Math.max(days, 21)))
    .slice(0, targetPool);

  const enriched = await mapLimit(candidates, 2, async (item) => {
    const jobId = extractWordPressJobId(item.link);
    if (!jobId) {
      return null;
    }

    try {
      const detail = JSON.parse(
        await fetchText(`https://authenticjobs.com/wp-json/wp/v2/job-listings/${jobId}`),
      );

      return {
        id: `authenticjobs-${detail.id}`,
        sourceSite: "authenticjobs.com",
        listingUrl: detail.link ?? item.link,
        externalUrl:
          normalizeExternalLink(detail?.meta?._application) ??
          normalizeExternalLink(detail?.meta?._company_website) ??
          null,
        title: cleanText(detail?.title?.rendered ?? item.title),
        company: cleanText(detail?.meta?._company_name ?? ""),
        sourceLabel: "Authentic Jobs",
        postedAt: detail.date_gmt ?? detail.date ?? item.pubDate ?? null,
        postedText: formatPostedText(detail.date_gmt ?? detail.date ?? item.pubDate ?? null),
        summary: truncate(detail?.content?.rendered ?? item.description ?? "", 600),
        labels: [
          detail?.meta?._job_location,
          detail?.meta?._remote_position ? "Remote" : null,
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchWeWorkRemotelyLeads(limit, days) {
  const feedXml = await fetchText("https://weworkremotely.com/remote-jobs.rss");
  const jobs = parseWeWorkRemotelyFeedItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, days))
    .slice(0, Math.max(limit * 2, limit));

  return jobs.slice(0, limit).map((item) => {
    const titleMatch = item.title.match(/^([^:]+):\s+(.+)$/);

    return {
      id: `weworkremotely-${slug(item.link)}`,
      sourceSite: "weworkremotely.com",
      listingUrl: item.link,
      externalUrl: pickBestExternalUrlFromText(item.description ?? "", [
        "weworkremotely.com",
        "we-work-remotely.imgix.net",
      ]),
      title: cleanText(titleMatch?.[2] ?? item.title),
      company: cleanText(titleMatch?.[1] ?? ""),
      sourceLabel: "We Work Remotely",
      postedAt: item.pubDate ?? null,
      postedText: formatPostedText(item.pubDate ?? null),
      summary: truncate(item.description ?? "", 600),
      labels: [item.region, item.country, item.state, item.category, item.type]
        .filter(Boolean)
        .map((value) => cleanText(value)),
    };
  });
}

async function fetchArbeitnowLeads(limit, days) {
  const payload = JSON.parse(await fetchText("https://www.arbeitnow.com/api/job-board-api?page=1"));
  const jobs = (Array.isArray(payload.data) ? payload.data : [])
    .filter((job) => job?.remote !== false)
    .filter((job) => isWithinDays(unixSecondsToIso(job.created_at), days))
    .slice(0, Math.max(limit * 2, limit));

  return jobs.slice(0, limit).map((job) => ({
    id: `arbeitnow-${job.slug ?? slug(job.url ?? job.title)}`,
    sourceSite: "arbeitnow.com",
    listingUrl: job.url,
    externalUrl: pickBestExternalUrlFromText(job.description ?? "", ["arbeitnow.com"]),
    title: cleanText(job.title),
    company: cleanText(job.company_name),
    sourceLabel: "Arbeitnow",
    postedAt: unixSecondsToIso(job.created_at),
    postedText: formatPostedText(unixSecondsToIso(job.created_at)),
    summary: truncate(job.description ?? "", 600),
    labels: [job.location, ...(job.tags ?? [])]
      .filter(Boolean)
      .map((value) => cleanText(value)),
  }));
}

async function fetchTheMuseLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(4, Math.max(2, Math.ceil(targetPool / 20)));
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1);
  const pageResults = await mapLimit(pageNumbers, 2, async (page) =>
    JSON.parse(
      await fetchText(
        `https://www.themuse.com/api/public/jobs?page=${page}&descending=true&location=Remote`,
      ),
    ),
  );

  const seen = new Set();
  const candidates = [];
  for (const payload of pageResults) {
    for (const job of payload?.results ?? []) {
      if (!job?.id || seen.has(job.id)) {
        continue;
      }
      seen.add(job.id);
      if (!isWithinDays(job.publication_date ?? null, days)) {
        continue;
      }
      if (
        !Array.isArray(job.locations) ||
        !job.locations.some((location) => /remote|flexible/i.test(location?.name ?? ""))
      ) {
        continue;
      }
      candidates.push(job);
      if (candidates.length >= targetPool) {
        break;
      }
    }
    if (candidates.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(candidates, 2, async (job) => {
    try {
      const detailHtml = await fetchText(job.refs?.landing_page ?? job.refs?.details ?? "");
      return {
        id: `themuse-${job.id}`,
        sourceSite: "themuse.com",
        listingUrl: job.refs?.landing_page ?? job.refs?.details ?? null,
        externalUrl: pickBestExternalUrlFromText(detailHtml, [
          "themuse.com",
          "themuse-renderer.vercel.app",
        ]),
        title: cleanText(job.name),
        company: cleanText(job?.company?.name ?? ""),
        sourceLabel: "The Muse",
        postedAt: job.publication_date ?? null,
        postedText: formatPostedText(job.publication_date ?? null),
        summary: truncate(job.contents ?? "", 600),
        labels: [
          ...(job.locations ?? []).map((item) => item?.name),
          ...(job.levels ?? []).map((item) => item?.name),
          ...(job.categories ?? []).map((item) => item?.name),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchRemoteDotComLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const pageCount = Math.min(4, Math.max(2, Math.ceil(targetPool / 10)));
  const pageUrls = Array.from({ length: pageCount }, (_, index) =>
    index === 0 ? "https://remote.com/jobs/all" : `https://remote.com/jobs/all?page=${index + 1}`,
  );
  const pageResults = await mapLimit(pageUrls, 2, async (url) =>
    extractRemoteDotComJobUrls(await fetchText(url)),
  );

  const seen = new Set();
  const listingUrls = [];
  for (const url of pageResults.flat()) {
    if (seen.has(url)) {
      continue;
    }
    seen.add(url);
    listingUrls.push(url);
    if (listingUrls.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(listingUrls, 2, async (listingUrl) => {
    try {
      const detailHtml = await fetchText(listingUrl);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      const postedAt = jobPosting?.datePosted ?? null;
      if (postedAt && !isWithinDays(postedAt, days)) {
        return null;
      }

      return {
        id: `remotecom-${slug(listingUrl)}`,
        sourceSite: "remote.com",
        listingUrl,
        externalUrl:
          pickBestExternalUrlFromText(detailHtml, ["remote.com"]) ??
          normalizeExternalLink(jobPosting?.hiringOrganization?.sameAs) ??
          null,
        title: cleanText(jobPosting?.title ?? ""),
        company: cleanText(jobPosting?.hiringOrganization?.name ?? ""),
        sourceLabel: "Remote Jobs / Remote",
        postedAt,
        postedText: formatPostedText(postedAt),
        summary: truncate(jobPosting?.description ?? "", 600),
        labels: [
          jobPosting?.employmentType,
          jobPosting?.jobLocationType,
          ...collectSchemaLocationNames(jobPosting ?? {}),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchReactJobsBoardLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const sitemapIndexXml = await fetchText("https://tryremote.com/sitemap.xml");
  const sitemapUrls = parseSitemapIndexEntries(sitemapIndexXml)
    .map((entry) => entry.loc)
    .filter(Boolean)
    .slice(0, Math.max(2, Math.ceil(targetPool / 50)));
  const pageResults = await mapLimit(sitemapUrls, 2, async (url) =>
    parseSitemapEntries(await fetchText(url))
      .map((entry) => entry.loc)
      .filter((loc) => /^https:\/\/tryremote\.com\/remote-jobs\/[^/?#]+$/i.test(loc)),
  );

  const seen = new Set();
  const listingUrls = [];
  for (const url of pageResults.flat()) {
    if (seen.has(url)) {
      continue;
    }
    seen.add(url);
    listingUrls.push(url);
    if (listingUrls.length >= targetPool) {
      break;
    }
  }

  const enriched = await mapLimit(listingUrls, 2, async (listingUrl) => {
    try {
      const detailHtml = await fetchText(listingUrl);
      const jobPosting = parseJobPostingJsonLd(detailHtml);
      const postedAt = jobPosting?.datePosted ?? null;
      if (postedAt && !isWithinDays(postedAt, days)) {
        return null;
      }

      return {
        id: `reactjobsboard-${slug(listingUrl)}`,
        sourceSite: "reactjobsboard.com",
        listingUrl,
        externalUrl: pickBestExternalUrlFromText(detailHtml, [
          "tryremote.com",
          "reactjobsboard.com",
        ]),
        title: cleanText(jobPosting?.title ?? ""),
        company: cleanText(jobPosting?.hiringOrganization?.name ?? ""),
        sourceLabel: "React Jobs Board / TRYremote",
        postedAt,
        postedText: formatPostedText(postedAt),
        summary: truncate(jobPosting?.description ?? "", 600),
        labels: [
          jobPosting?.employmentType,
          jobPosting?.jobLocationType,
          ...collectSchemaLocationNames(jobPosting ?? {}),
        ]
          .filter(Boolean)
          .map((value) => cleanText(value)),
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchLaraJobsLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const feedXml = await fetchText("https://larajobs.com/feed/");
  const candidates = parseRssItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, Math.max(days, 21)))
    .slice(0, targetPool);

  const enriched = await mapLimit(candidates, 2, async (item) => {
    try {
      const detailHtml = await fetchText(item.link);
      const contactEmail = extractEmail(detailHtml);

      return {
        id: `larajobs-${slug(item.link)}`,
        sourceSite: "larajobs.com",
        listingUrl: item.link,
        externalUrl:
          buildMailtoUrl(contactEmail) ??
          pickBestExternalUrlFromText(detailHtml, ["larajobs.com"]) ??
          null,
        title: cleanText(item.title),
        company: inferCompanyFromEmailAddress(contactEmail),
        sourceLabel: "LaraJobs",
        postedAt: item.pubDate ?? null,
        postedText: formatPostedText(item.pubDate ?? null),
        summary: truncate(
          item.description || "Application form captured from LaraJobs feed/detail page.",
          600,
        ),
        labels: [],
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchWordpressJobsLeads(limit, days) {
  const targetPool = Math.max(limit * 2, limit);
  const feedXml = await fetchText("https://jobs.wordpress.net/feed/");
  const candidates = parseRssItems(feedXml)
    .filter((item) => isWithinDays(item.pubDate ?? null, Math.max(days, 14)))
    .slice(0, targetPool);

  const enriched = await mapLimit(candidates, 2, async (item) => {
    try {
      const detailHtml = await fetchText(item.link);
      const contactEmail = extractEmail(detailHtml);

      return {
        id: `wordpressjobs-${slug(item.link)}`,
        sourceSite: "jobs.wordpress.net",
        listingUrl: item.link,
        externalUrl: buildMailtoUrl(contactEmail),
        title: cleanText(item.title),
        company: inferCompanyFromEmailAddress(contactEmail),
        sourceLabel: "WordPress Jobs",
        postedAt: item.pubDate ?? null,
        postedText: formatPostedText(item.pubDate ?? null),
        summary: truncate(item.description ?? "", 600),
        labels: [],
      };
    } catch {
      return null;
    }
  });

  return enriched.filter(Boolean).slice(0, limit);
}

async function fetchGreenhouseBoardLeads(config, limit, days) {
  const payload = JSON.parse(
    await fetchText(
      `https://boards-api.greenhouse.io/v1/boards/${config.boardToken}/jobs?content=true`,
    ),
  );
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];

  return jobs
    .filter((job) => isWithinDays(job.first_published ?? job.updated_at ?? null, days))
    .sort((a, b) =>
      compareDatesDesc(a.first_published ?? a.updated_at ?? null, b.first_published ?? b.updated_at ?? null),
    )
    .slice(0, limit)
    .map((job) => {
      const listingUrl =
        normalizeExternalLink(job.absolute_url) ??
        `https://job-boards.greenhouse.io/${config.boardToken}/jobs/${job.id}`;
      const labels = dedupeTextValues([
        job.location?.name,
        ...((job.departments ?? []).map((item) => item?.name)),
        ...((job.offices ?? []).flatMap((item) => [item?.name, item?.location])),
        ...((job.metadata ?? []).flatMap((item) => {
          if (!item?.name && !item?.value) {
            return [];
          }
          if (item?.value) {
            return [`${item.name}: ${item.value}`];
          }
          return [item.name];
        })),
      ]);
      const publishedAt = job.first_published ?? job.updated_at ?? null;

      return {
        id: `greenhouse-${config.boardToken}-${job.id}`,
        sourceSite: config.sourceSite,
        listingUrl,
        externalUrl: listingUrl,
        title: cleanText(job.title),
        company: cleanText(job.company_name ?? config.companyName),
        sourceLabel: config.sourceLabel,
        postedAt: publishedAt,
        postedText: formatPostedText(publishedAt),
        summary: truncate(job.content ?? labels.join(" | "), 600),
        labels,
      };
    });
}

function collectSchemaLocationNames(jobPosting) {
  const values = [];
  const requirements = Array.isArray(jobPosting?.applicantLocationRequirements)
    ? jobPosting.applicantLocationRequirements
    : jobPosting?.applicantLocationRequirements
      ? [jobPosting.applicantLocationRequirements]
      : [];

  for (const item of requirements) {
    if (item?.name) {
      values.push(item.name);
    }
  }

  if (jobPosting?.jobLocation?.address?.addressCountry) {
    values.push(jobPosting.jobLocation.address.addressCountry);
  }

  return values;
}

function parseNextDataPageProps(html) {
  const match = html.match(
    /<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/i,
  );
  if (!match) {
    return null;
  }

  try {
    return JSON.parse(match[1])?.props?.pageProps ?? null;
  } catch {
    return null;
  }
}

function parseWindowJsonState(html, stateName) {
  const escaped = stateName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`window\\.${escaped}\\s*=\\s*([\\s\\S]*?)<\\/script>`, "i");
  const match = html.match(pattern);
  if (!match) {
    return null;
  }

  try {
    return JSON.parse(match[1].trim().replace(/;\s*$/, ""));
  } catch {
    return null;
  }
}

function extractJustRemoteDetail(state, href) {
  for (const detail of Object.values(state?.singleJobState ?? {})) {
    if (!detail || typeof detail !== "object") {
      continue;
    }
    if (detail.href === href || detail.href === href.replace(/^\//, "")) {
      return detail;
    }
  }
  return null;
}

function parseJsonLdBlocks(html) {
  const blocks = [];
  const scripts = html.matchAll(
    /<script[^>]*type=(?:"|')?application\/ld\+json(?:"|')?[^>]*>([\s\S]*?)<\/script>/gi,
  );

  for (const script of scripts) {
    try {
      const payload = JSON.parse(script[1]);
      if (Array.isArray(payload)) {
        blocks.push(...payload);
      } else {
        blocks.push(payload);
      }
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }

  return blocks;
}

function parseJsonLdItemListJobs(html) {
  const jobs = [];

  for (const block of parseJsonLdBlocks(html)) {
    if (block?.["@type"] !== "ItemList" || !Array.isArray(block.itemListElement)) {
      continue;
    }
    for (const item of block.itemListElement) {
      if (item?.item?.["@type"] === "JobPosting") {
        jobs.push(item.item);
      }
    }
  }

  return jobs;
}

function parseSitemapIndexEntries(xmlText) {
  const entries = [];
  const matches = xmlText.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/gi);

  for (const match of matches) {
    const block = match[1];
    const loc = decodeHtml((block.match(/<loc>([\s\S]*?)<\/loc>/i) ?? [])[1] ?? "").trim();
    if (!loc) {
      continue;
    }
    const lastmod = cleanText((block.match(/<lastmod>([\s\S]*?)<\/lastmod>/i) ?? [])[1] ?? "");
    entries.push({ loc, lastmod: lastmod || null });
  }

  return entries;
}

function parseSitemapEntries(xmlText) {
  const entries = [];
  const matches = xmlText.matchAll(/<url>([\s\S]*?)<\/url>/gi);

  for (const match of matches) {
    const block = match[1];
    const loc = decodeHtml((block.match(/<loc>([\s\S]*?)<\/loc>/i) ?? [])[1] ?? "").trim();
    if (!loc) {
      continue;
    }
    const lastmod = cleanText((block.match(/<lastmod>([\s\S]*?)<\/lastmod>/i) ?? [])[1] ?? "");
    entries.push({ loc, lastmod: lastmod || null });
  }

  return entries;
}

function parseRssItems(xmlText) {
  const items = [];
  const matches = xmlText.matchAll(/<item>([\s\S]*?)<\/item>/gi);

  for (const match of matches) {
    const block = match[1];
    const title = cleanText((block.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1] ?? "");
    const link = decodeHtml((block.match(/<link>([\s\S]*?)<\/link>/i) ?? [])[1] ?? "").trim();
    if (!link) {
      continue;
    }
    const pubDate = cleanText((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) ?? [])[1] ?? "");
    const description = cleanText(
      (block.match(/<description>([\s\S]*?)<\/description>/i) ?? [])[1] ?? "",
    );
    items.push({
      title,
      link,
      pubDate: pubDate || null,
      description: description || null,
    });
  }

  return items;
}

function parseWeWorkRemotelyFeedItems(xmlText) {
  const items = [];
  const matches = xmlText.matchAll(/<item>([\s\S]*?)<\/item>/gi);

  for (const match of matches) {
    const block = match[1];
    const title = cleanText((block.match(/<title>([\s\S]*?)<\/title>/i) ?? [])[1] ?? "");
    const link = decodeHtml((block.match(/<link>([\s\S]*?)<\/link>/i) ?? [])[1] ?? "").trim();
    if (!link) {
      continue;
    }

    items.push({
      title,
      link,
      pubDate: cleanText((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) ?? [])[1] ?? "") || null,
      description: cleanText(
        (block.match(/<description>([\s\S]*?)<\/description>/i) ?? [])[1] ?? "",
      ),
      region: cleanText((block.match(/<region>([\s\S]*?)<\/region>/i) ?? [])[1] ?? ""),
      country: cleanText((block.match(/<country>([\s\S]*?)<\/country>/i) ?? [])[1] ?? ""),
      state: cleanText((block.match(/<state>([\s\S]*?)<\/state>/i) ?? [])[1] ?? ""),
      category: cleanText((block.match(/<category>([\s\S]*?)<\/category>/i) ?? [])[1] ?? ""),
      type: cleanText((block.match(/<type>([\s\S]*?)<\/type>/i) ?? [])[1] ?? ""),
    });
  }

  return items;
}

function extractRemoteDotComJobUrls(html) {
  const urls = [];
  const seen = new Set();

  for (const match of html.matchAll(
    /href="(\/jobs\/[a-z0-9-]+-c[a-z0-9]+\/[a-z0-9-]+-j[a-z0-9]+)"/gi,
  )) {
    const listingUrl = absolutize("https://remote.com", match[1]);
    if (seen.has(listingUrl)) {
      continue;
    }
    seen.add(listingUrl);
    urls.push(listingUrl);
  }

  return urls;
}

function extractWordPressJobId(url) {
  const match = String(url ?? "").match(/\/job\/(\d+)\//i);
  return match ? match[1] : null;
}

function splitCommaLabels(value) {
  return String(value ?? "")
    .split(",")
    .map((item) => cleanText(item))
    .filter(Boolean);
}

function parseMonthDayDate(text) {
  const match = String(text ?? "")
    .trim()
    .match(/^(\d{1,2})\s+([A-Za-z]{3,})$/);
  if (!match) {
    return null;
  }

  const monthNames = {
    jan: 0,
    feb: 1,
    mar: 2,
    apr: 3,
    may: 4,
    jun: 5,
    jul: 6,
    aug: 7,
    sep: 8,
    oct: 9,
    nov: 10,
    dec: 11,
  };
  const day = Number.parseInt(match[1], 10);
  const month = monthNames[match[2].slice(0, 3).toLowerCase()];
  if (!Number.isFinite(day) || month === undefined) {
    return null;
  }

  let year = new Date().getUTCFullYear();
  let timestamp = Date.UTC(year, month, day);
  if (timestamp > Date.now() + 2 * 24 * 60 * 60 * 1000) {
    year -= 1;
    timestamp = Date.UTC(year, month, day);
  }

  return new Date(timestamp).toISOString();
}

function unixSecondsToIso(value) {
  if (!Number.isFinite(value)) {
    return null;
  }
  return new Date(value * 1000).toISOString();
}

function inferCompanyFromYuanChengTitle(title) {
  const clean = cleanText(title);
  const match = clean.match(/^(.+?)(?:\u516c\u53f8)?\u62db\u8058/);
  return match ? cleanText(match[1]) : "";
}

function inferCompanyFromWorkNomadsTitle(title) {
  const clean = cleanText(title);
  const match = clean.match(/@\s*(.+)$/);
  return match ? cleanText(match[1]) : "";
}

function inferCompanyFromRemoteGameJobsTitle(title) {
  const clean = cleanText(title);
  const match = clean.match(/^(.+?)\s+is hiring\b/i);
  return match ? cleanText(match[1]) : "";
}

function inferCompanyFromEmailAddress(email) {
  const domain = String(email ?? "").split("@")[1] ?? "";
  const label = domain.split(".")[0] ?? "";
  if (!label) {
    return "";
  }

  return label
    .split(/[-_]+/)
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(" ");
}

function pickBestExternalUrlFromText(text, sourceHosts = []) {
  const normalizedSourceHosts = sourceHosts.map((host) =>
    host.toLowerCase().replace(/^www\./, ""),
  );
  const candidates = listExternalUrlsFromText(text).filter((candidate) => {
    try {
      const hostname = new URL(candidate).hostname.toLowerCase().replace(/^www\./, "");
      return !normalizedSourceHosts.some(
        (sourceHost) => hostname === sourceHost || hostname.endsWith(`.${sourceHost}`),
      );
    } catch {
      return false;
    }
  });

  let best = null;
  let bestScore = -Infinity;

  for (const candidate of candidates) {
    const score = scoreExternalUrl(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return bestScore > -20 ? best : null;
}

function listExternalUrlsFromText(text) {
  const decoded = decodeHtml(String(text ?? ""));
  const matches = decoded.matchAll(/https?:\/\/[^\s"'<>`]+/gi);
  const seen = new Set();
  const urls = [];

  for (const match of matches) {
    const normalized = normalizeExternalLink(
      match[0].replace(/[),.;\\]+$/g, "").replace(/&quot;.*$/i, ""),
    );
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    urls.push(normalized);
  }

  return urls;
}

function scoreExternalUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return -200;
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.toLowerCase();
  const text = `${host}${pathname}`;
  let score = 0;

  if (/\.(png|jpe?g|svg|webp|gif|css|js|woff2?|ico|json)([?#]|$)/i.test(pathname)) {
    score -= 200;
  }
  if (
    /(twitter|facebook|instagram|tiktok|youtube|discord|producthunt|news\.ycombinator|logo\.dev|schema\.org|simpleanalytics|googleapis|gstatic|googletagmanager|cloudfront|cdn|w3\.org)/i.test(
      host,
    )
  ) {
    score -= 120;
  }
  if (/(chat\.openai\.com|chatgpt\.com)/i.test(host)) {
    score -= 120;
  }
  if (/^blog\./i.test(host) || /\/(blog|insights|news)\b/i.test(pathname)) {
    score -= 90;
  }
  if (ATS_HOST_HINTS.some((hint) => text.includes(hint))) {
    score += 120;
  }
  if (/(apply|career|careers|jobs|job)\b/i.test(pathname)) {
    score += 30;
  }
  if (
    /(linkedin\.com\/(company|school|feed|posts?)|linkedin\.com\/jobs|indeed\.com|glassdoor\.com|ziprecruiter\.com)/i.test(
      text,
    )
  ) {
    score -= 60;
  }
  if (/docs\.google\.com/i.test(host)) {
    score += 20;
  }
  if (parsed.search.length > 120) {
    score -= 10;
  }

  return score;
}

function normalizeExternalLink(value) {
  if (!value) {
    return null;
  }

  const decoded = decodeHtml(String(value)).trim();
  if (!decoded) {
    return null;
  }
  if (/^mailto:/i.test(decoded)) {
    return decoded;
  }
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(decoded)) {
    return decoded;
  }
  if (decoded.startsWith("//")) {
    return `https:${decoded}`;
  }
  return `https://${decoded.replace(/^\/+/, "")}`;
}

function buildMailtoUrl(email) {
  if (!email) {
    return null;
  }
  return `mailto:${email.toLowerCase()}`;
}

function extractEmail(text) {
  const decoded = decodeHtml(stripHtml(String(text ?? "")));
  const match = decoded.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
  return match ? match[0] : null;
}

function extractMailtoHref(html) {
  const content = decodeHtml(String(html ?? ""));
  const matches = content.matchAll(/mailto:[^"'\\\s>]+/gi);
  for (const match of matches) {
    const candidate = normalizeExternalLink(match[0]);
    if (!candidate) {
      continue;
    }
    const normalized = candidate.toLowerCase();
    if (normalized.includes("%1$s") || normalized.includes("hello@jobspresso.co")) {
      continue;
    }
    return candidate;
  }
  return null;
}

function extractJobspressoCompanyUrl(html) {
  const match = String(html ?? "").match(
    /<a href="([^"]+)" target="_blank" class="job_listing-website">/i,
  );
  return match ? normalizeExternalLink(match[1]) : null;
}

function extractYCombinatorCompanyUrl(html) {
  const match = String(html ?? "").match(/&quot;website&quot;:&quot;([^"]+?)&quot;/i);
  return match ? normalizeExternalLink(match[1]) : null;
}

function cleanEscapedUrl(value) {
  return decodeHtml(String(value ?? ""))
    .replace(/\\u0026/gi, "&")
    .replace(/\\\//g, "/")
    .replace(/\\+$/g, "")
    .trim();
}

function extractBalancedSegment(text, startIndex, openChar, closeChar) {
  if (startIndex < 0 || startIndex >= text.length || text[startIndex] !== openChar) {
    return null;
  }

  let depth = 0;
  for (let index = startIndex; index < text.length; index += 1) {
    const char = text[index];
    if (char === openChar) {
      depth += 1;
      continue;
    }
    if (char === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return text.slice(startIndex, index + 1);
      }
    }
  }

  return null;
}

function scoreLead(lead, profileData) {
  const haystack = [
    lead.title,
    lead.company,
    lead.sourceLabel,
    lead.summary,
    lead.postedText,
    ...(lead.labels ?? []),
  ]
    .filter(Boolean)
    .join(" | ")
    .toLowerCase();

  let score = 0;
  const reasons = [];

  const projectTerms = [
    "兼职",
    "part-time",
    "project",
    "项目",
    "contract",
    "freelance",
    "顾问",
    "维护",
    "support",
    "灵活",
    "remote",
    "远程",
  ];

  const techTerms = [
    "ai",
    "llm",
    "automation",
    "自动化",
    "脚本",
    "爬虫",
    "api",
    "数据",
    "开发",
    "全栈",
    "前端",
    "后端",
    "网站",
    "web",
    "tool",
    "平台",
    "小程序",
  ];

  const maintenanceTerms = ["维护", "support", "运维", "迭代", "修复", "长期合作"];

  const suspiciousTerms = ["gmail.com", "tg:", "telegram", "wechat", "vx:", "wx:", "寰俊"];

  const projectHits = countHits(haystack, projectTerms);
  if (projectHits > 0) {
    score += Math.min(30, projectHits * 8);
    reasons.push(`project-fit:${projectHits}`);
  }

  const techHits = countHits(haystack, techTerms);
  if (techHits > 0) {
    score += Math.min(35, techHits * 7);
    reasons.push(`tech-fit:${techHits}`);
  }

  const maintenanceHits = countHits(haystack, maintenanceTerms);
  if (maintenanceHits > 0) {
    score += Math.min(15, maintenanceHits * 5);
    reasons.push(`maintenance:${maintenanceHits}`);
  }

  const positiveHits = countHits(haystack, profileData.priorityKeywords);
  if (positiveHits > 0) {
    score += Math.min(20, positiveHits * 3);
    reasons.push(`priority:${positiveHits}`);
  }

  const negativeHits = countHits(haystack, profileData.negativeKeywords);
  if (negativeHits > 0) {
    score -= Math.min(40, negativeHits * 10);
    reasons.push(`negative:${negativeHits}`);
  }

  const suspiciousHits = countHits(haystack, suspiciousTerms);
  if (suspiciousHits > 0) {
    score -= Math.min(36, suspiciousHits * 12);
    reasons.push(`suspicious:${suspiciousHits}`);
  }

  if (lead.externalUrl) {
    score += 5;
    reasons.push("source-link");
  }

  const sourceBonus = SOURCE_SCORE_BONUS[lead.sourceSite] ?? 0;
  if (sourceBonus > 0) {
    score += sourceBonus;
    reasons.push(`source:${lead.sourceSite}`);
  }

  const originScore = originScoreBonus(lead.originStatus);
  if (originScore !== 0) {
    score += originScore;
    reasons.push(`origin:${lead.originStatus ?? "unknown"}`);
  }

  const recommendedAction = pickAction(haystack, score);
  const offer = chooseOffer(haystack, profileData.serviceOffers);

  return {
    ...lead,
    score,
    scoreReasons: reasons,
    recommendedAction,
    offerId: offer?.id ?? null,
    offerLabel: offer?.label ?? null,
    offerTimeframe: offer?.timeframe ?? null,
    offerDeliverable: offer?.deliverable ?? null,
  };
}

function originScoreBonus(originStatus) {
  if (originStatus === "official-ats") {
    return 16;
  }
  if (originStatus === "official-company") {
    return 12;
  }
  if (originStatus === "company-email" || originStatus === "official-source") {
    return 8;
  }
  if (originStatus === "unverified") {
    return -24;
  }
  return 0;
}

function pickAction(haystack, score) {
  if (score < 10) {
    return "skip";
  }
  if (/[兼职]|part-time|project|项目|contract|freelance|顾问|维护|support/i.test(haystack)) {
    return "direct-outreach";
  }
  if (/ai|llm|automation|自动化|脚本|爬虫|api|数据|开发|全栈|前端|后端|网站|web/i.test(haystack)) {
    return "pitch-scoped-delivery";
  }
  return "manual-review";
}

function chooseOffer(haystack, offers) {
  let best = null;
  let bestScore = -1;

  for (const offer of offers) {
    const hits = countHits(haystack, offer.keywords);
    if (hits > bestScore) {
      best = offer;
      bestScore = hits;
    }
  }

  return best;
}

function dedupeLeads(leads) {
  const byUrl = new Map();
  const withoutUrl = [];

  for (const lead of leads) {
    const canonicalUrl = canonicalLeadUrl(lead);
    if (!canonicalUrl) {
      withoutUrl.push(lead);
      continue;
    }
    const existing = byUrl.get(canonicalUrl);
    if (!existing || compareLeadPreference(lead, existing) > 0) {
      byUrl.set(canonicalUrl, lead);
    }
  }

  const byContent = new Map();
  for (const lead of [...byUrl.values(), ...withoutUrl]) {
    const key = `${normalize(lead.title)}|${normalize(lead.company)}|${normalize(lead.summary)}`;
    const existing = byContent.get(key);
    if (!existing || compareLeadPreference(lead, existing) > 0) {
      byContent.set(key, lead);
    }
  }

  return [...byContent.values()];
}

function filterBlockedLeads(leads) {
  return leads.filter((lead) => !isBlockedLead(lead));
}

function isBlockedLead(lead) {
  const sourceLabel = normalize(lead.sourceLabel);
  if (BLOCKED_SOURCE_TOKENS.some((token) => sourceLabel.includes(token))) {
    return true;
  }

  if (!lead.externalUrl) {
    return false;
  }

  try {
    const host = new URL(lead.externalUrl).hostname.toLowerCase();
    return BLOCKED_EXTERNAL_HOSTS.has(host);
  } catch {
    return false;
  }
}

function countHits(haystack, words) {
  return words.reduce(
    (count, word) => count + (haystack.includes(String(word).toLowerCase()) ? 1 : 0),
    0,
  );
}

function isRecentRelativeText(text, days) {
  const normalized = normalize(text);
  if (!normalized) {
    return true;
  }
  if (
    normalized === "new" ||
    normalized.includes("hour") ||
    normalized.includes("minute") ||
    normalized.includes("just now")
  ) {
    return true;
  }

  const amount = Number.parseInt((normalized.match(/(\d+)/) ?? [])[1] ?? "", 10);
  if (!Number.isFinite(amount)) {
    return true;
  }
  if (normalized.includes("day")) {
    return amount <= days;
  }
  if (normalized.includes("week")) {
    return amount * 7 <= days;
  }
  if (normalized.includes("month")) {
    return amount * 30 <= days;
  }

  return true;
}

function isWithinDays(dateText, days) {
  if (!dateText) {
    return true;
  }
  const timestamp = Date.parse(dateText);
  if (!Number.isFinite(timestamp)) {
    return true;
  }
  return Date.now() - timestamp <= Math.max(1, days) * 24 * 60 * 60 * 1000;
}

function isExpiredDate(dateText) {
  if (!dateText) {
    return false;
  }
  const timestamp = Date.parse(dateText);
  if (!Number.isFinite(timestamp)) {
    return false;
  }
  return timestamp < Date.now();
}

function formatPostedText(dateText) {
  if (!dateText) {
    return null;
  }
  const timestamp = Date.parse(dateText);
  if (Number.isFinite(timestamp)) {
    return new Date(timestamp).toISOString().slice(0, 10);
  }
  return cleanText(dateText);
}

function cleanText(text) {
  return decodeHtml(stripHtml(text)).replace(/\s+/g, " ").trim();
}

function stripHtml(text) {
  return text.replace(/<[^>]*>/g, " ");
}

function decodeHtml(text) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number.parseInt(value, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, value) =>
      String.fromCodePoint(Number.parseInt(value, 16)),
    );
}

function firstMatch(text, pattern) {
  const match = text.match(pattern);
  return match ? cleanText(match[1]) : null;
}

function dedupeTextValues(values) {
  const seen = new Set();
  const result = [];

  for (const value of values) {
    const clean = cleanText(value ?? "");
    const key = normalize(clean);
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(clean);
  }

  return result;
}

function dedupeLeadArrayByKey(items, keyFn) {
  const seen = new Set();
  const result = [];

  for (const item of items) {
    const key = normalize(keyFn(item) ?? "");
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(item);
  }

  return result;
}

function parseJobPostingJsonLd(html) {
  for (const payload of parseJsonLdBlocks(html)) {
    if (payload?.["@type"] === "JobPosting") {
      return payload;
    }
    if (Array.isArray(payload)) {
      const match = payload.find((item) => item?.["@type"] === "JobPosting");
      if (match) {
        return match;
      }
    }
  }

  return null;
}

function inferCompanyFromTitle(title) {
  const match = title.match(/^(.+?)招聘/);
  return match ? cleanText(match[1]) : "";
}

function truncate(text, maxLength) {
  const clean = cleanText(text);
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, Math.max(0, maxLength - 1)).trim()}…`;
}

function normalize(text) {
  return String(text ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

function normalizeUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    if (parsed.pathname !== "/") {
      parsed.pathname = parsed.pathname.replace(/\/+$/, "");
    }
    return parsed.toString().toLowerCase();
  } catch {
    return null;
  }
}

function canonicalLeadUrl(lead) {
  const listingUrl = normalizeUrl(lead.listingUrl);
  const externalUrl = normalizeUrl(lead.externalUrl);
  if (!externalUrl) {
    return listingUrl;
  }
  if (shouldPreferListingUrlForCanonical(lead.externalUrl, lead.listingUrl)) {
    return listingUrl ?? externalUrl;
  }
  return externalUrl ?? listingUrl;
}

function shouldPreferListingUrlForCanonical(externalUrl, listingUrl) {
  if (!externalUrl) {
    return false;
  }
  if (/^mailto:/i.test(externalUrl)) {
    return true;
  }

  try {
    const parsedExternal = new URL(externalUrl);
    const normalizedPath = parsedExternal.pathname.replace(/\/+$/, "");
    if (!normalizedPath) {
      return true;
    }
    if (listingUrl) {
      const parsedListing = new URL(listingUrl);
      if (parsedListing.hostname.toLowerCase() === parsedExternal.hostname.toLowerCase()) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

function compareLeadPreference(a, b) {
  return leadPreferenceScore(a) - leadPreferenceScore(b);
}

function leadPreferenceScore(lead) {
  return (
    (SOURCE_PREFERENCE[lead.sourceSite] ?? 0) * 100 +
    (lead.externalUrl ? 20 : 0) +
    ((lead.labels?.length ?? 0) > 0 ? 10 : 0) +
    (lead.company ? 5 : 0) +
    (lead.summary ? 3 : 0)
  );
}

function slug(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function compareDatesDesc(a, b) {
  if (!a && !b) {
    return 0;
  }
  if (!a) {
    return 1;
  }
  if (!b) {
    return -1;
  }
  return new Date(b).getTime() - new Date(a).getTime();
}

function absolutize(baseUrl, href) {
  return new URL(href, baseUrl).toString();
}

async function fetchText(url, attempt = 1) {
  const maxAttempts = 3;

  try {
    const response = await fetch(url, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0 Safari/537.36",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
      redirect: "follow",
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.text();
  } catch (error) {
    if (attempt >= maxAttempts) {
      throw new Error(`Failed to fetch ${url}: ${error.message}`);
    }
    await sleep(1500 * attempt);
    return fetchText(url, attempt + 1);
  }
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await worker(items[currentIndex], currentIndex);
      await sleep(500);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

await main();
