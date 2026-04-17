import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveFirstExistingPath } from "./config-utils.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jobHuntRoot = path.resolve(__dirname, "..", "..");

export const defaultResumeSourceCandidates = [
  path.join(jobHuntRoot, "resume", "master-resume-source.json"),
  path.join(jobHuntRoot, "resume", "master-resume-source.example.json"),
];

const trackCatalog = {
  aigc_content: {
    defaultHeadline: "AIGC内容编导 / AI视频工作流策划",
    baseSummary:
      "有 AIGC 内容策划、流程拆解和跨环节协同经验。近期持续在 AI 视频能力封装、内容生产流程设计和叙事型原型项目里负责结构梳理与交付衔接，写简历时优先呈现与目标岗位最相关的真实项目和可证明结果。",
    hints: [
      "aigc",
      "内容",
      "编导",
      "导演",
      "制片",
      "脚本",
      "剧本",
      "分镜",
      "镜头",
      "节奏",
      "短剧",
      "漫剧",
      "动态漫",
      "视频",
      "选题",
      "策划",
      "storyboard",
      "prompt",
      "runway",
      "midjourney",
      "sd",
      "mj",
      "即梦",
    ],
    fallbackKeywords: ["AIGC内容编导", "AI视频工作流", "内容策划"],
    projectTerms: [
      "aigc",
      "内容",
      "编导",
      "导演",
      "制片",
      "剧本",
      "脚本",
      "分镜",
      "镜头",
      "节奏",
      "短剧",
      "漫剧",
      "动态漫",
      "视频",
      "选题",
      "策划",
      "工作流",
      "交付",
      "剪辑",
      "包装",
    ],
    projectLimit: 3,
    projectBulletCount: 2,
    experienceLimit: 2,
    experienceBulletCount: 2,
    sectionTitles: {
      target: "求职意向",
      highlights: "个人优势",
      projects: "核心项目",
      experience: "相关经历",
      skills: "核心技能",
      education: "教育背景",
    },
    skillGroups: [
      {
        label: "内容策划",
        items: [
          "选题策划与脚本拆解",
          "分镜与叙事节奏设计",
          "用户研究与题材洞察",
        ],
      },
      {
        label: "流程协同",
        items: [
          "AI视频工作流设计",
          "内容生产SOP / 网关封装",
          "跨角色协作推进",
        ],
      },
      {
        label: "工具与复盘",
        items: [
          "AIGC工具协同",
          "数据复盘与内容迭代",
          "AI 工具应用",
        ],
      },
    ],
    roleVariants: [
      {
        id: "production",
        matchAny: ["制片", "编导"],
        headline: "AI项目制片 / AIGC内容编导",
        summary:
          "有 AI 视频项目策划、流程拆解和跨环节推进经验。近期持续做 AI 视频能力封装、内容生产流程设计和移动端叙事原型，能把需求转成脚本思路、分镜节点、风格说明和交付步骤。",
        projectNameBoosts: [
          "manman AIGC内容生产工作流",
          "AI-movie gateway / adapter",
          "回生活 / Life Like Me",
        ],
        projectBoostTerms: ["制片", "编导", "风格", "脚本", "分镜", "交付", "协同", "项目"],
        experienceBoostTerms: ["协调", "交付", "推进", "项目", "部门"],
        projectNamePenalties: ["女性消费市场调研建模项目"],
        featureBullets: [
          "能把需求拆成脚本思路、分镜节点、风格说明和交付步骤，推进内容协作更稳。",
        ],
        backfillChecklist: [
          "补 1 份脚本或分镜拆解样张，证明你能把题材落到镜头和节奏。",
          "补 1 份项目排期 / 节点清单，证明你能做流程统筹和交付推进。",
        ],
      },
      {
        id: "script",
        matchAny: ["编剧", "创作"],
        headline: "AI短剧编剧 / AIGC内容策划",
        summary:
          "有题材包装、内容结构拆解和用户洞察方向的项目积累。近期持续做内容生产流程、移动端叙事原型和用户研究项目，能把主题、角色、剧情钩子与分镜结构整理成可执行方案。",
        projectNameBoosts: [
          "回生活 / Life Like Me",
          "manman AIGC内容生产工作流",
          "女性消费市场调研建模项目",
        ],
        projectBoostTerms: ["编剧", "创作", "题材", "剧情", "角色", "分镜", "叙事", "脚本", "节奏"],
        experienceBoostTerms: ["分析", "调研", "用户", "表达", "协作"],
        projectNamePenalties: ["AI-movie gateway / adapter", "本地求职自动化工具"],
        featureBullets: [
          "能把题材、角色关系、剧情钩子和分镜式结构整理成更适合 AI 生产的内容方案。",
        ],
        backfillChecklist: [
          "补 1 份剧情梗概或人物小传样张，证明脚本与角色塑造能力。",
          "补 1 份分镜式脚本或台词节奏页，证明内容能落到成片结构。",
        ],
      },
      {
        id: "pipeline",
        matchAny: ["工程师", "制作师", "制作"],
        headline: "AI影视工作流执行 / AIGC视频制作",
        summary:
          "有 AIGC 视频流程拆解、工具接入和交付串联经验。近期持续做 AI 视频能力封装、内容生产流程和自动化脚本，能把文生图、素材组织、剪辑包装和结果回传串成稳定流程。",
        projectNameBoosts: [
          "AI-movie gateway / adapter",
          "manman AIGC内容生产工作流",
          "本地求职自动化工具",
        ],
        projectBoostTerms: ["工作流", "AI视频", "文生图", "图生视频", "素材", "剪辑", "成片", "交付", "AIGC"],
        experienceBoostTerms: ["流程", "系统", "导出", "效率", "数据"],
        projectNamePenalties: ["回生活 / Life Like Me", "女性消费市场调研建模项目"],
        featureBullets: [
          "熟悉把文生图、图生视频、剪辑包装和结果回传串成可复用步骤，方便团队接手执行。",
        ],
        backfillChecklist: [
          "补 1 份工具链流程图，证明你理解从文生图到成片的链路。",
          "补 1 份提示词 / 素材组织说明，证明你能稳定复现画面与节奏。",
        ],
      },
    ],
  },
  ai_data: {
    defaultHeadline: "AI 自动化 / 数据分析 / 流程优化",
    baseSummary:
      "具备经济统计、数据分析、流程推进和增长执行背景，做过 Python 建模、CRM 客户分层、跨系统数据打通、KPI 看板、本地求职自动化工具和内容工作流封装。擅长把分散的数据、流程和信息整理成可复用的工作流，适合数据分析、运营自动化、流程优化、轻量内部工具等岗位。",
    hints: [
      "ai",
      "llm",
      "automation",
      "python",
      "node.js",
      "node",
      "api",
      "data",
      "数据",
      "分析",
      "流程",
      "自动化",
      "工具",
      "脚本",
      "爬虫",
      "报表",
      "kpi",
      "crm",
      "工作流",
      "gateway",
      "网关",
      "封装",
      "support",
      "维护",
    ],
    fallbackKeywords: ["AI 自动化", "数据分析", "流程优化"],
    projectTerms: [
      "自动化",
      "数据",
      "建模",
      "流程",
      "工具",
      "分析",
      "工作流",
      "网关",
      "封装",
    ],
    projectLimit: 2,
    projectBulletCount: 2,
    experienceLimit: 3,
    experienceBulletCount: 2,
    sectionTitles: {
      target: "求职意向",
      highlights: "个人优势",
      projects: "项目经历",
      experience: "工作经历",
      skills: "核心技能",
      education: "教育背景",
    },
    skillGroups: [
      {
        label: "开发与自动化",
        items: [
          "Python",
          "Node.js",
          "数据抓取 / 自动化",
        ],
      },
      {
        label: "分析与报表",
        items: [
          "数据清洗与分析",
          "Excel / KPI 看板",
          "流程梳理与报表提效",
        ],
      },
      {
        label: "业务协同",
        items: [
          "CRM 客户分层",
          "工作流设计 / 技能封装",
          "跨部门协作推进",
          "AI 工具应用",
        ],
      },
    ],
    roleVariants: [],
  },
  content_ops: {
    defaultHeadline: "内容运营 / 电商内容执行",
    baseSummary:
      "具备外贸增长、社媒账号冷启动、关键词优化、客户分层和数据复盘背景，做过阿里国际站搭建、产品上架与推广素材优化、LinkedIn / Facebook / Instagram 账号冷启动、CRM 客户分层、消费市场调研建模和小红书内容工作流设计。能把内容执行、用户理解和数据优化结合起来，适合内容运营、电商内容、媒介执行、种草协同等岗位。",
    hints: [
      "内容",
      "运营",
      "电商",
      "商品",
      "上架",
      "种草",
      "小红书",
      "选题",
      "卡片",
      "封面",
      "图文",
      "模板",
      "社媒",
      "social",
      "media",
      "campaign",
      "增长",
      "流量",
      "关键词",
      "rfq",
      "询盘",
      "阿里国际站",
      "listing",
      "素材",
      "媒介",
    ],
    fallbackKeywords: ["内容运营", "电商内容", "数据复盘"],
    projectTerms: [
      "市场",
      "调研",
      "内容",
      "用户",
      "增长",
      "运营",
      "小红书",
      "选题",
      "卡片",
      "封面",
      "工作流",
    ],
    projectLimit: 2,
    projectBulletCount: 2,
    experienceLimit: 2,
    experienceBulletCount: 2,
    sectionTitles: {
      target: "求职意向",
      highlights: "个人优势",
      projects: "项目经历",
      experience: "相关经历",
      skills: "核心技能",
      education: "教育背景",
    },
    skillGroups: [
      {
        label: "内容执行",
        items: [
          "内容素材优化",
          "关键词优化",
          "小红书选题与卡片内容协同",
        ],
      },
      {
        label: "增长协同",
        items: [
          "社媒账号冷启动",
          "用户标签与客户分层",
          "数据复盘",
        ],
      },
      {
        label: "流程工具",
        items: [
          "内容工作流设计 / 技能封装",
          "Excel / 表格协作",
          "AI 提效工具",
          "跨部门协作推进",
        ],
      },
    ],
    roleVariants: [],
  },
};

const keywordCatalog = [
  { label: "Python", terms: ["python"], tracks: ["ai_data"] },
  { label: "Node.js", terms: ["node.js", "nodejs", "node"], tracks: ["ai_data"] },
  { label: "AI 自动化", terms: ["ai", "llm", "automation", "自动化"], tracks: ["ai_data"] },
  { label: "数据分析", terms: ["data", "分析", "报表", "kpi"], tracks: ["ai_data"] },
  { label: "流程优化", terms: ["流程", "协同", "提效", "优化"], tracks: ["ai_data"] },
  { label: "CRM 客户分层", terms: ["crm", "客户分层", "标签"], tracks: ["ai_data", "content_ops"] },
  { label: "工作流设计", terms: ["workflow", "工作流", "网关", "gateway", "封装"], tracks: ["ai_data", "content_ops"] },
  { label: "小红书内容工作流", terms: ["小红书", "xhs", "选题", "卡片", "封面"], tracks: ["content_ops"] },
  { label: "内容运营", terms: ["内容", "种草", "媒介"], tracks: ["content_ops"] },
  { label: "电商内容", terms: ["电商", "商品", "上架", "listing"], tracks: ["content_ops"] },
  { label: "社媒冷启动", terms: ["社媒", "linkedin", "facebook", "instagram"], tracks: ["content_ops"] },
  { label: "关键词优化", terms: ["关键词", "rfq", "询盘"], tracks: ["content_ops"] },
  { label: "用户研究", terms: ["用户", "调研", "访谈"], tracks: ["content_ops", "ai_data", "aigc_content"] },
  {
    label: "剧本策划",
    terms: ["剧本", "脚本", "剧情", "梗概", "人物小传", "分集"],
    tracks: ["aigc_content"],
  },
  {
    label: "分镜与镜头",
    terms: ["分镜", "镜头", "运镜", "转场", "节奏"],
    tracks: ["aigc_content"],
  },
  {
    label: "短剧 / 漫剧",
    terms: ["短剧", "漫剧", "动态漫", "ai漫剧", "ai短剧", "漫画短剧"],
    tracks: ["aigc_content"],
  },
  {
    label: "AI视频工作流",
    terms: [
      "视频",
      "aigc",
      "runway",
      "midjourney",
      "stable diffusion",
      "comfyui",
      "prompt",
      "文生图",
      "图生视频",
      "剪辑",
      "即梦",
      "mj",
      "sd",
    ],
    tracks: ["aigc_content"],
  },
  {
    label: "制片协同",
    terms: ["制片", "统筹", "协同", "交付", "流程"],
    tracks: ["aigc_content"],
  },
];

export async function loadMasterResume(
  sourcePath = null,
) {
  const resolvedPath =
    sourcePath ??
    (await resolveFirstExistingPath(
      defaultResumeSourceCandidates,
      "resume source JSON",
    ));
  const raw = await fs.readFile(resolvedPath, "utf8");
  return JSON.parse(raw);
}

export async function createTailoredResumeArtifacts({
  lead,
  outputDir,
  resumeSourcePath = null,
  trackId = null,
}) {
  const masterResume = await loadMasterResume(resumeSourcePath);
  const tailoredResume = buildTailoredResume({
    lead,
    masterResume,
    trackId,
  });

  await fs.mkdir(outputDir, { recursive: true });

  const markdownPath = path.join(outputDir, "resume-tailored-cn.md");
  const fitPath = path.join(outputDir, "resume-fit.json");

  await fs.writeFile(markdownPath, `${renderTailoredResume(tailoredResume)}\n`, "utf8");
  await fs.writeFile(
    fitPath,
    `${JSON.stringify(buildFitPayload(tailoredResume), null, 2)}\n`,
    "utf8",
  );

  return {
    trackId: tailoredResume.trackId,
    headline: tailoredResume.headline,
    matchedKeywords: tailoredResume.matchedKeywords,
    markdownPath,
    fitPath,
  };
}

export function buildLeadFromJobDescription({
  title,
  company = null,
  text,
}) {
  const safeTitle = title?.trim() || "目标岗位";
  const safeCompany = company?.trim() || "unknown-company";
  return {
    id: `manual-${slug(`${safeTitle}-${safeCompany}`) || "job"}`,
    title: safeTitle,
    company,
    sourceSite: "manual",
    sourceLabel: "manual",
    listingUrl: null,
    externalUrl: null,
    summary: text.trim(),
    labels: [],
    score: null,
    recommendedAction: "manual-review",
  };
}

export function renderTailoredResume(resume) {
  const lines = [
    `# ${resume.name}`,
    "",
    resume.headline,
    resume.contact,
    "",
    `## ${resume.sectionTitles.target}`,
    "",
    resume.targetRoleText,
    resume.summary,
    "",
    `## ${resume.sectionTitles.highlights}`,
    "",
  ];

  for (const bullet of resume.highlightBullets) {
    lines.push(`- ${bullet}`);
  }

  lines.push("");
  lines.push(`## ${resume.sectionTitles.projects}`);
  lines.push("");
  for (const project of resume.projects) {
    const title = project.subtitle
      ? `${project.name} | ${project.subtitle}`
      : project.name;
    lines.push(`**${title}**`);
    lines.push(project.period);
    lines.push("");
    for (const bullet of project.bullets) {
      lines.push(`- ${bullet}`);
    }
    lines.push("");
  }

  lines.push(`## ${resume.sectionTitles.experience}`);
  lines.push("");
  for (const entry of resume.experience) {
    lines.push(`**${entry.company} | ${entry.role}**`);
    lines.push(entry.period);
    lines.push("");
    for (const bullet of entry.bullets) {
      lines.push(`- ${bullet}`);
    }
    lines.push("");
  }

  lines.push(`## ${resume.sectionTitles.skills}`);
  lines.push("");
  for (const line of resume.skillLines) {
    lines.push(`- ${line}`);
  }
  lines.push("");

  lines.push(`## ${resume.sectionTitles.education}`);
  lines.push("");
  lines.push(
    `**${resume.education.school} | ${resume.education.degree} | ${resume.education.major}**`,
  );
  lines.push(resume.education.period);
  lines.push("");
  lines.push(`- 主修课程：${resume.education.courses}`);
  if (resume.education.english) {
    lines.push(`- 英语水平：${resume.education.english}`);
  }

  return lines.join("\n");
}

function buildTailoredResume({
  lead,
  masterResume,
  trackId,
}) {
  const resolvedTrackId = trackId ?? detectTrack(lead);
  const track = trackCatalog[resolvedTrackId] ?? trackCatalog.ai_data;
  const haystack = buildLeadHaystack(lead);
  const matchedKeywords = collectMatchedKeywords(haystack, resolvedTrackId, track);
  const roleVariant = resolveRoleVariant(lead, track, haystack);
  const selectedProjects = tailorProjects(
    masterResume.projects ?? [],
    track,
    haystack,
    roleVariant,
  );
  const selectedExperience = tailorExperience(
    masterResume.experience ?? [],
    track,
    haystack,
    roleVariant,
  );
  const selectedSkills = rankSkills(track, matchedKeywords, haystack);

  return {
    lead,
    trackId: resolvedTrackId,
    roleVariantId: roleVariant?.id ?? null,
    name: masterResume.basics.name,
    headline: roleVariant?.headline ?? track.defaultHeadline,
    contact: [
      masterResume.basics.location,
      masterResume.basics.phone,
      masterResume.basics.email,
    ]
      .filter(Boolean)
      .join(" | "),
    targetRoleText: buildTargetRoleText(lead),
    summary: roleVariant?.summary ?? track.baseSummary,
    highlightBullets: buildHighlightBullets({
      track,
      roleVariant,
      projects: selectedProjects,
      experience: selectedExperience,
      haystack,
    }),
    skillLines: buildSkillLines(track, selectedSkills),
    skills: selectedSkills,
    projects: selectedProjects,
    experience: selectedExperience,
    education: masterResume.education,
    matchedKeywords,
    sectionTitles: track.sectionTitles,
    backfillChecklist: buildBackfillChecklist({
      lead,
      trackId: resolvedTrackId,
      roleVariant,
      matchedKeywords,
    }),
  };
}

function buildFitPayload(resume) {
  return {
    leadId: resume.lead.id,
    title: resume.lead.title,
    company: resume.lead.company ?? null,
    trackId: resume.trackId,
    roleVariantId: resume.roleVariantId,
    headline: resume.headline,
    targetRoleText: resume.targetRoleText,
    matchedKeywords: resume.matchedKeywords,
    selectedSkills: resume.skills,
    skillLines: resume.skillLines,
    selectedProjects: resume.projects.map((project) => project.name),
    selectedExperience: resume.experience.map((entry) => ({
      company: entry.company,
      role: entry.role,
      period: entry.period,
    })),
    backfillChecklist: resume.backfillChecklist,
    notes: [
      "This draft prioritizes recruiter readability and target-role relevance over generic completeness.",
      "Keep only claims you can support with files, scripts, screenshots, or walkthroughs before sending.",
      "Write the target-fit version first, then patch proof gaps with the checklist before delivery.",
      "Use the backfill checklist to patch proof gaps instead of padding unrelated experience.",
    ],
  };
}

function detectTrack(lead) {
  const haystack = buildLeadHaystack(lead);
  const scoredTracks = Object.entries(trackCatalog).map(([id, track]) => ({
    id,
    score: track.hints.reduce(
      (total, hint) => total + (haystack.includes(normalizeText(hint)) ? 1 : 0),
      0,
    ),
  }));

  scoredTracks.sort((a, b) => b.score - a.score);

  if (scoredTracks[0]?.score === 0) {
    return "ai_data";
  }

  return scoredTracks[0].id;
}

function resolveRoleVariant(lead, track, haystack) {
  const titleHaystack = normalizeText(lead.title);

  for (const variant of track.roleVariants ?? []) {
    const titleMatched = (variant.matchAny ?? []).some((term) =>
      titleHaystack.includes(normalizeText(term)),
    );
    if (titleMatched) {
      return variant;
    }
  }

  for (const variant of track.roleVariants ?? []) {
    const bodyMatched = (variant.matchAny ?? []).some((term) =>
      haystack.includes(normalizeText(term)),
    );
    if (bodyMatched) {
      return variant;
    }
  }

  return null;
}

function collectMatchedKeywords(haystack, trackId, track) {
  const matched = keywordCatalog
    .filter((entry) => {
      if (entry.tracks && !entry.tracks.includes(trackId)) {
        return false;
      }
      return entry.terms.some((term) => haystack.includes(normalizeText(term)));
    })
    .map((entry) => entry.label);

  return dedupe([
    ...matched,
    ...track.fallbackKeywords,
  ]).slice(0, 6);
}

function rankSkills(track, matchedKeywords, haystack) {
  const skillEntries = (track.skillGroups ?? []).flatMap((group, groupIndex) =>
    group.items.map((skill, itemIndex) => ({
      skill,
      groupIndex,
      itemIndex,
    })),
  );

  const ranked = skillEntries
    .map((entry) => ({
      ...entry,
      score:
        matchedKeywords.reduce(
          (total, keyword) =>
            total + (entry.skill.includes(keyword) || keyword.includes(entry.skill) ? 3 : 0),
          0,
        ) +
        (haystack.includes(normalizeText(entry.skill)) ? 2 : 0),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.groupIndex - b.groupIndex ||
        a.itemIndex - b.itemIndex,
    )
    .map((item) => item.skill);

  return dedupe(ranked).slice(0, 8);
}

function buildSkillLines(track, selectedSkills) {
  const lines = [];

  for (const group of track.skillGroups ?? []) {
    const matchedItems = group.items.filter((item) => selectedSkills.includes(item));
    if (matchedItems.length > 0) {
      lines.push(`${group.label}：${matchedItems.join(" / ")}`);
    }
  }

  return lines;
}

function tailorExperience(experience, track, haystack, roleVariant = null) {
  const rankedEntries = experience.map((entry, index) => {
    const rankedBullets = rankBullets(
      entry.bullets ?? [],
      track,
      haystack,
      roleVariant?.experienceBoostTerms ?? [],
    );
    const entryScore =
      scoreText(`${entry.company} ${entry.role}`, track, haystack, {
        boostTerms: roleVariant?.experienceBoostTerms ?? [],
      }) * 2 +
      rankedBullets.slice(0, 2).reduce((total, bullet) => total + bullet.score, 0);

    return {
      entry,
      rankedBullets,
      index,
      score: entryScore,
    };
  });

  const selected = selectRelevantEntries(
    rankedEntries,
    track.experienceLimit ?? experience.length,
  );

  return selected.map((item, rankIndex) => ({
    ...item.entry,
    bullets: item.rankedBullets
      .slice(
        0,
        resolveEntryBulletCount({
          rankedBullets: item.rankedBullets,
          preferredCount: track.experienceBulletCount ?? 2,
          score: item.score,
          rankIndex,
          maxCount: 3,
        }),
      )
      .map((bullet) => bullet.text),
  }));
}

function tailorProjects(projects, track, haystack, roleVariant = null) {
  const rankedProjects = projects.map((project, index) => {
    const rankedBullets = rankBullets(
      project.bullets ?? [],
      track,
      haystack,
      roleVariant?.projectBoostTerms ?? [],
    );
    const projectScore =
      scoreText(
        [
          project.name,
          project.subtitle ?? "",
          (project.keywords ?? []).join(" "),
        ].join(" "),
        track,
        haystack,
        {
          boostTerms: roleVariant?.projectBoostTerms ?? [],
          nameBoosts: roleVariant?.projectNameBoosts ?? [],
          namePenalties: roleVariant?.projectNamePenalties ?? [],
        },
      ) * 2 +
      rankedBullets.slice(0, 2).reduce((total, bullet) => total + bullet.score, 0);

    return {
      project,
      rankedBullets,
      index,
      score: projectScore,
    };
  });

  const selected = selectRelevantEntries(
    rankedProjects,
    track.projectLimit ?? projects.length,
  );

  return selected.map((item, rankIndex) => ({
    ...item.project,
    bullets: item.rankedBullets
      .slice(
        0,
        resolveEntryBulletCount({
          rankedBullets: item.rankedBullets,
          preferredCount: track.projectBulletCount ?? 2,
          score: item.score,
          rankIndex,
          maxCount: 3,
        }),
      )
      .map((bullet) => bullet.text),
  }));
}

function selectRelevantEntries(entries, limit) {
  const positive = entries.filter((item) => item.score > 0);
  const pool = positive.length > 0 ? positive : entries;

  return pool
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit);
}

function resolveEntryBulletCount({
  rankedBullets,
  preferredCount,
  score,
  rankIndex,
  maxCount,
}) {
  const baseCount = Math.min(
    maxCount,
    pickBulletCount(rankedBullets, preferredCount),
  );

  if (rankIndex === 0 && score >= 14) {
    return Math.min(maxCount, Math.max(baseCount, preferredCount + 1));
  }

  if (rankIndex > 0 && score < 10) {
    return 1;
  }

  if (rankIndex > 0 && score < 14) {
    return Math.min(baseCount, Math.max(1, preferredCount - 1));
  }

  return Math.max(1, baseCount);
}

function pickBulletCount(rankedBullets, preferredCount) {
  const bestScore = rankedBullets[0]?.score ?? 0;

  if (bestScore >= 10) {
    return Math.min(3, preferredCount + 1);
  }

  if (bestScore >= 4) {
    return preferredCount;
  }

  return Math.max(1, preferredCount - 1);
}

function buildHighlightBullets({
  track,
  roleVariant,
  projects,
  experience,
  haystack,
}) {
  const candidates = [];

  for (const bullet of roleVariant?.featureBullets ?? []) {
    candidates.push({ text: bullet, score: 100 });
  }

  for (const project of projects.slice(0, 2)) {
    const firstBullet = project.bullets?.[0];
    if (firstBullet) {
      candidates.push({
        text: firstBullet,
        score: scoreText(`${project.name} ${project.subtitle ?? ""} ${firstBullet}`, track, haystack) + 8,
      });
    }
  }

  const rankedExperienceBullets = [];
  for (const entry of experience) {
    for (const bullet of entry.bullets ?? []) {
      rankedExperienceBullets.push({
        text: bullet,
        score:
          scoreText(`${entry.role} ${bullet}`, track, haystack) +
          (isQuantifiedBullet(bullet) ? 6 : 0),
      });
    }
  }

  rankedExperienceBullets.sort((a, b) => b.score - a.score);
  for (const bullet of rankedExperienceBullets.slice(0, 1)) {
    candidates.push(bullet);
  }

  for (const project of projects) {
    for (const bullet of project.bullets ?? []) {
      candidates.push({
        text: bullet,
        score: scoreText(`${project.name} ${project.subtitle ?? ""} ${bullet}`, track, haystack) + 3,
      });
    }
  }

  for (const entry of experience) {
    for (const bullet of entry.bullets ?? []) {
      candidates.push({
        text: bullet,
        score: scoreText(`${entry.role} ${bullet}`, track, haystack),
      });
    }
  }

  return dedupeByNormalizedText(
    candidates
      .sort((a, b) => b.score - a.score)
      .map((item) => item.text.trim()),
  ).slice(0, 3);
}

function buildBackfillChecklist({
  lead,
  trackId,
  roleVariant,
  matchedKeywords,
}) {
  const checklist = [...(roleVariant?.backfillChecklist ?? [])];
  const haystack = buildLeadHaystack(lead);

  if (trackId === "aigc_content") {
    if (!matchedKeywords.includes("分镜与镜头") && haystack.includes("分镜")) {
      checklist.push("补 1 页分镜说明或镜头语言样张，避免简历只停在流程层。");
    }
    if (!matchedKeywords.includes("剧本策划") && (haystack.includes("编剧") || haystack.includes("脚本"))) {
      checklist.push("补 1 页剧情节奏或台词样张，避免岗位觉得你只会工具不会内容。");
    }
    if (haystack.includes("成片") || haystack.includes("交付")) {
      checklist.push("补 1 份从需求到成片的流程图或案例截图，证明你有结果导向而不是只会描述。");
    }
  }

  return dedupe(checklist).slice(0, 4);
}

function rankBullets(bullets, track, haystack, boostTerms = []) {
  return bullets
    .map((text, index) => ({
      text,
      index,
      score: scoreText(text, track, haystack, { boostTerms }),
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
}

function scoreText(text, track, haystack, options = {}) {
  const textHaystack = normalizeText(text);
  let score = 0;

  for (const hint of track.hints ?? []) {
    if (textHaystack.includes(normalizeText(hint))) {
      score += 2;
    }
  }

  for (const term of track.projectTerms ?? []) {
    if (textHaystack.includes(normalizeText(term))) {
      score += 1;
    }
  }

  for (const keyword of collectOverlapKeywords(haystack, textHaystack)) {
    if (textHaystack.includes(keyword)) {
      score += 2;
    }
  }

  score += scoreByTerms(textHaystack, options.boostTerms ?? [], 3);
  score += scoreByTerms(textHaystack, options.nameBoosts ?? [], 6);
  score -= scoreByTerms(textHaystack, options.namePenalties ?? [], 8);

  if (/\d+[%+]/.test(text) || /\d+\s*(个|家|项|周|月)/.test(text)) {
    score += 1;
  }

  return score;
}

function scoreByTerms(textHaystack, terms, weight) {
  return (terms ?? []).reduce(
    (total, term) =>
      total + (textHaystack.includes(normalizeText(term)) ? weight : 0),
    0,
  );
}

function isQuantifiedBullet(text) {
  return /\d+[%+]/.test(text) || /\d+\s*(个|家|项|周|月)/.test(text);
}

function collectOverlapKeywords(haystack, textHaystack) {
  return keywordCatalog.flatMap((entry) =>
    entry.terms
      .map((term) => normalizeText(term))
      .filter((term) => haystack.includes(term) && textHaystack.includes(term)),
  );
}

function buildTargetRoleText(lead) {
  return `目标岗位：${lead.title ?? "待定岗位"}`;
}

function buildLeadHaystack(lead) {
  return normalizeText(
    [
      lead.title,
      lead.company,
      lead.summary,
      ...(lead.labels ?? []),
    ]
      .filter(Boolean)
      .join(" "),
  );
}

function dedupeByNormalizedText(items) {
  const seen = new Set();
  const result = [];

  for (const item of items) {
    const normalized = normalizeText(item);
    if (!normalized || seen.has(normalized)) {
      continue;
    }
    seen.add(normalized);
    result.push(item);
  }

  return result;
}

function normalizeText(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function dedupe(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function slug(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}
