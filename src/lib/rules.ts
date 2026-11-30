import { readFileSync } from "node:fs";
import path from "node:path";

export type RulesSection = { title: string; items: string[] };
export type Rules = { title: string; sections: RulesSection[]; closing: string[] };

const isHeading = (line: string) => /[A-Z]/.test(line) && line === line.toUpperCase() && line.length < 40;

/**
 * Parses the official rules text exactly as the organizers wrote it:
 * ALL CAPS lines are section headings (repeats and "CONT." are merged into
 * one section); every other non empty line is one rule.
 */
export function parseRules(raw: string): Rules {
  const lines = raw
    .replace(/\v/g, "")
    .split(/\r?\n/)
    .map((l) => l.trim());

  let title = "";
  const sections: RulesSection[] = [];
  const closing: string[] = [];
  let current: RulesSection | null = null;
  let inClosing = false;

  for (const line of lines) {
    if (!line) continue;
    if (!title && isHeading(line)) {
      title = line;
      continue;
    }
    if (/^and the most important rule/i.test(line)) inClosing = true;
    if (inClosing) {
      closing.push(line);
      continue;
    }
    if (isHeading(line)) {
      const name = line.replace(/\s+CONT\.?$/i, "");
      current = sections.find((s) => s.title === name) ?? null;
      if (!current) {
        current = { title: name, items: [] };
        sections.push(current);
      }
      continue;
    }
    if (current) current.items.push(line);
  }
  return { title, sections, closing };
}

export function loadRules(): Rules {
  return parseRules(readFileSync(path.join(process.cwd(), "src/content/rules.txt"), "utf8"));
}
