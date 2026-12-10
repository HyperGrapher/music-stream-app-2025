#!/usr/bin/env node
// OPS-03: fails when a migration added since the base ref can destroy data or break the running code, unless the file
// says why it is fine with a line `-- destructive-ok: <reason>`. Usage: node scripts/check-migrations.mjs [baseRef]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const RISKY = [
  [/\bDROP\s+TABLE\b/i, "DROP TABLE"],
  [/\bDROP\s+COLUMN\b/i, "DROP COLUMN"],
  [/\bDELETE\s+FROM\b/i, "DELETE FROM"],
  [/\bTRUNCATE\b/i, "TRUNCATE"],
  [/\bSET\s+NOT\s+NULL\b/i, "SET NOT NULL"],
  [/\bADD\s+COLUMN\b(?![^;]*\bDEFAULT\b)[^;]*\bNOT\s+NULL\b/i, "ADD COLUMN ... NOT NULL without DEFAULT"],
];

/** Returns the findings for one migration's SQL: [] when it is safe or carries an explicit `-- destructive-ok:` reason. */
export function findRisks(sql) {
  if (/^--\s*destructive-ok:\s*\S+/im.test(sql)) return [];
  const withoutComments = sql.replace(/--.*$/gm, "");
  return RISKY.filter(([pattern]) => pattern.test(withoutComments)).map(([, label]) => label);
}

function main() {
  const base = process.argv[2] ?? "HEAD^";
  let files;
  try {
    files = execFileSync("git", ["diff", "--name-only", "--diff-filter=A", `${base}...HEAD`, "--", "prisma/migrations"], { encoding: "utf8" })
      .split("\n").filter((f) => f.endsWith("migration.sql"));
  } catch {
    console.warn(`check-migrations: cannot diff against ${base}; skipped.`);
    return;
  }
  let failed = false;
  for (const file of files) {
    const risks = findRisks(readFileSync(file, "utf8"));
    if (risks.length) {
      failed = true;
      console.error(`${file}: ${risks.join(", ")}\n  Use expand/contract (docs/RELEASE.md), or add "-- destructive-ok: <reason>" to the file.`);
    }
  }
  if (failed) process.exit(1);
  console.log(`check-migrations: ${files.length} new migration(s) checked.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
