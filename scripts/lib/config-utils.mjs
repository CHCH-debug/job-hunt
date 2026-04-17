import fs from "node:fs/promises";

export async function resolveFirstExistingPath(candidates, label) {
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error(
    `Missing ${label}. Tried:\n${candidates.map((candidate) => `- ${candidate}`).join("\n")}`,
  );
}

export async function readJsonWithFallback(candidates, label) {
  const resolvedPath = await resolveFirstExistingPath(candidates, label);
  const raw = await fs.readFile(resolvedPath, "utf8");
  return {
    path: resolvedPath,
    data: JSON.parse(raw),
  };
}

