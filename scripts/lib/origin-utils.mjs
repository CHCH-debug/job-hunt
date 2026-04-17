export const ATS_HOST_HINTS = [
  "greenhouse",
  "ashby",
  "ashbyhq",
  "lever",
  "smartrecruiters",
  "workdayjobs",
  "myworkdayjobs",
  "job-boards",
  "jobs.",
  "careers",
  "boards.greenhouse",
  "jobs.ashbyhq",
  "applytojob",
  "icims",
  "jobvite",
  "teamtailor",
  "personio",
  "recruitee",
  "bamboohr",
];

const DISCOVERY_HOSTS = [
  "remote-info.cn",
  "remote-china.top",
  "v2ex.com",
  "yuancheng.work",
  "remotecn.com",
  "realworkfromanywhere.com",
  "remotive.com",
  "jobspresso.co",
  "himalayas.app",
  "ycombinator.com",
  "remoteok.com",
  "workingnomads.com",
  "justremote.co",
  "dailyremote.com",
  "dynamitejobs.com",
  "remote.co",
  "remoterocketship.com",
  "4dayweek.io",
  "remote.io",
  "arc.dev",
  "remotegamejobs.com",
  "nodesk.co",
  "jobicy.com",
  "workew.com",
  "authenticjobs.com",
  "arbeitnow.com",
  "themuse.com",
  "remote.com",
  "reactjobsboard.com",
  "tryremote.com",
  "larajobs.com",
  "jobs.wordpress.net",
  "weworkremotely.com",
  "linkedin.com",
  "indeed.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "monster.com",
];

const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "qq.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "yahoo.com",
  "163.com",
  "126.com",
  "yeah.net",
  "proton.me",
  "protonmail.com",
]);

const UNVERIFIED_HOST_PATTERNS = [
  /(^|\.)docs\.google\.com$/i,
  /(^|\.)forms\.gle$/i,
  /(^|\.)airtable\.com$/i,
  /(^|\.)notion\.site$/i,
  /(^|\.)notion\.so$/i,
  /(^|\.)typeform\.com$/i,
  /(^|\.)coda\.io$/i,
  /(^|\.)telegram\.org$/i,
  /(^|\.)t\.me$/i,
  /(^|\.)whatsapp\.com$/i,
  /(^|\.)discord\.(gg|com)$/i,
  /(^|\.)facebook\.com$/i,
  /(^|\.)instagram\.com$/i,
  /(^|\.)x\.com$/i,
  /(^|\.)twitter\.com$/i,
  /(^|\.)youtube\.com$/i,
];

export function isVerifiedOriginStatus(status) {
  return (
    status === "official-ats" ||
    status === "official-company" ||
    status === "company-email" ||
    status === "official-source"
  );
}

export function isOfficialApplyUrl(url) {
  const status = classifyUrlOrigin(url);
  return status === "official-ats" || status === "official-company";
}

export function classifyLeadOrigin({ sourceKind, externalUrl, listingUrl }) {
  const primaryUrl = externalUrl ?? listingUrl ?? null;
  const status = classifyUrlOrigin(primaryUrl);

  if (isVerifiedOriginStatus(status)) {
    return status;
  }

  if (sourceKind === "official" && primaryUrl) {
    return status === "missing" ? "official-source" : "official-company";
  }

  return "unverified";
}

export function classifyUrlOrigin(url) {
  if (!url) {
    return "missing";
  }

  const normalized = String(url).trim();
  if (!normalized) {
    return "missing";
  }

  if (/^mailto:/i.test(normalized)) {
    const email = normalized.replace(/^mailto:/i, "").trim().split("?")[0].toLowerCase();
    const domain = email.split("@")[1] ?? "";
    if (!domain) {
      return "unverified";
    }
    return FREE_EMAIL_DOMAINS.has(domain) ? "personal-email" : "company-email";
  }

  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return "unverified";
  }

  const host = normalizeHost(parsed.hostname);
  const text = `${host}${parsed.pathname.toLowerCase()}`;

  if (UNVERIFIED_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
    return "unverified";
  }

  if (ATS_HOST_HINTS.some((hint) => text.includes(hint))) {
    return "official-ats";
  }

  if (
    DISCOVERY_HOSTS.some(
      (discoveryHost) =>
        host === discoveryHost || host.endsWith(`.${discoveryHost}`),
    )
  ) {
    return "discovery-platform";
  }

  return "official-company";
}

function normalizeHost(hostname) {
  return String(hostname ?? "")
    .toLowerCase()
    .replace(/^www\./, "");
}
