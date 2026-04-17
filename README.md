# Job Hunt Toolkit

Local-first job lead collection and application-pack generation for remote, project-based, and AI-adjacent roles.

This public repo is a cleaned portfolio version:

- live personal data, tailored resumes, tracker history, outreach logs, and generated files are intentionally excluded
- runtime config falls back to `*.example.json`, so the repo still runs after clone
- sample inputs live in [`examples/`](./examples) for quick inspection without exposing private material

## What It Does

- collects public job leads from remote boards, ATS pages, and selected official company career sites
- normalizes duplicate listings and prefers direct-source links when possible
- scores leads for project-fit, AI/automation relevance, and source trust
- generates outreach drafts for the top leads
- syncs a persistent tracker for follow-up status
- builds per-lead application packs with tailored messaging and resume drafts
- renders tailored resume markdown into `.docx` and `.pdf`

## Stack

- Node.js 20+ for scraping, scoring, tracker sync, and pack generation
- Python 3.11+ for Word/PDF resume rendering
- `python-docx` and `reportlab` for document export

## Quick Start

```powershell
git clone <your-repo-url>
cd job-hunt
python -m pip install -r requirements.txt
```

The repo works with example files out of the box:

- `config/profile.example.json`
- `resume/master-resume-source.example.json`
- `examples/candidate-profile.example.json`

To customize it for your own workflow, copy and edit:

```powershell
Copy-Item config\\profile.example.json config\\profile.json
Copy-Item resume\\master-resume-source.example.json resume\\master-resume-source.json
```

## Commands

Fetch and score fresh leads:

```powershell
npm run fetch
```

Generate outreach from the latest lead file:

```powershell
npm run outreach
```

Sync the persistent tracker:

```powershell
npm run tracker
```

Generate a daily shortlist:

```powershell
npm run shortlist
```

Build application packs for the strongest leads:

```powershell
npm run packs -- --min-score 35 --top 5
```

Generate a tailored resume from a sample lead file:

```powershell
npm run resume -- --input .\\examples\\sample-leads.json --lead sample-ai-workflow-ops
```

Generate a tailored resume from a pasted JD:

```powershell
npm run resume -- --job-file .\\examples\\sample-job-description.txt --job-title "AI Workflow Operator" --company "Example Co."
```

Render markdown resumes to Word/PDF:

```powershell
npm run resume -- --input .\\examples\\sample-leads.json --lead sample-ai-workflow-ops --render
```

Update tracker status:

```powershell
node .\\scripts\\update-status.mjs --lead sample-ai-workflow-ops --status contacted --channel email --note "Sent first outreach"
```

## Repo Layout

- `scripts/`: fetch, scoring, tracker, outreach, and pack-generation scripts
- `resume/`: resume renderer and structured resume source example
- `config/`: scoring and offer framing config
- `examples/`: sample lead file, sample job description, and anonymized candidate data

Generated runtime outputs are intentionally git-ignored:

- `data/`
- `tracker/`
- `outreach/`
- `packs/`
- `exports/`
- `resume/output/`
- `resume/tailored/`

## Safety Boundary

- no login automation against job boards
- no auto-submit against restricted platforms
- no private profile, tracker, or application history in the public repo
- only public-source collection plus human-reviewed sending

## Notes

- source availability changes over time, and some boards rate-limit or intermittently block scraping
- the fetch layer is intentionally best-effort: failed sources log warnings instead of breaking the whole run
- this repo is Windows-friendly because that is where it was originally built, but the Node pipeline is otherwise portable
