import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type CheatTag = "cheater" | "sniper" | "sus" | "legit" | "friend";

export interface CheatEntry {
  name: string;
  uuid?: string;
  tag: CheatTag;
  reason?: string;
  evidence?: string;
  source: string; // who reported it: "self", a friend, an imported list name...
  confidence: number; // 0-100
  addedAt: number;
  updatedAt: number;
  expiresAt?: number;
}

export interface CheatListFile {
  version: 1;
  name?: string;
  entries: CheatEntry[];
}

const VALID_TAGS: CheatTag[] = ["cheater", "sniper", "sus", "legit", "friend"];

/**
 * A self-hosted cheat-info list, in the spirit of Seraph/Urchin but owned
 * by the user: local JSON database with tags, reasons, evidence links,
 * confidence, expiry, and import/export so lists can be shared as files
 * (for example through a GitHub repository) and merged.
 */
export class CheatDb {
  private entries = new Map<string, CheatEntry>();

  constructor(
    readonly filePath = process.env.PROXY_CHEAT_DB ??
      join(process.cwd(), "data", "cheat-db.json"),
  ) {}

  get size(): number {
    return this.entries.size;
  }

  async load(): Promise<number> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      return this.importJson(raw, "local");
    } catch {
      return 0;
    }
  }

  async save(): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, this.exportJson("my-list"), "utf8");
  }

  add(input: {
    name: string;
    tag: CheatTag;
    reason?: string;
    evidence?: string;
    source?: string;
    confidence?: number;
    uuid?: string;
    expiresInDays?: number;
  }): CheatEntry {
    const now = Date.now();
    const key = input.name.toLowerCase();
    const existing = this.entries.get(key);
    const entry: CheatEntry = {
      name: input.name,
      uuid: input.uuid ?? existing?.uuid,
      tag: input.tag,
      reason: input.reason ?? existing?.reason,
      evidence: input.evidence ?? existing?.evidence,
      source: input.source ?? existing?.source ?? "self",
      confidence: clampConfidence(input.confidence ?? existing?.confidence ?? 80),
      addedAt: existing?.addedAt ?? now,
      updatedAt: now,
      expiresAt: input.expiresInDays
        ? now + input.expiresInDays * 24 * 60 * 60 * 1000
        : existing?.expiresAt,
    };
    this.entries.set(key, entry);
    return entry;
  }

  remove(name: string): boolean {
    return this.entries.delete(name.toLowerCase());
  }

  get(name: string, now = Date.now()): CheatEntry | undefined {
    const entry = this.entries.get(name.toLowerCase());
    if (!entry) return undefined;
    if (entry.expiresAt && entry.expiresAt < now) return undefined;
    return entry;
  }

  list(now = Date.now()): CheatEntry[] {
    return [...this.entries.values()]
      .filter((entry) => !entry.expiresAt || entry.expiresAt >= now)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  stats(): Record<CheatTag, number> {
    const counts: Record<CheatTag, number> = {
      cheater: 0,
      sniper: 0,
      sus: 0,
      legit: 0,
      friend: 0,
    };
    for (const entry of this.list()) counts[entry.tag]++;
    return counts;
  }

  exportJson(listName?: string): string {
    const file: CheatListFile = { version: 1, name: listName, entries: this.list() };
    return JSON.stringify(file, null, 2);
  }

  /** Merge an exported list. Newer updatedAt wins; returns merged count. */
  importJson(raw: string, defaultSource: string): number {
    const parsed = JSON.parse(raw) as CheatListFile | CheatEntry[];
    const incoming = Array.isArray(parsed) ? parsed : parsed.entries;
    if (!Array.isArray(incoming)) throw new Error("invalid cheat list format");
    const listName = Array.isArray(parsed) ? undefined : parsed.name;
    let merged = 0;
    for (const item of incoming) {
      if (!item?.name || !VALID_TAGS.includes(item.tag)) continue;
      const key = item.name.toLowerCase();
      const existing = this.entries.get(key);
      if (existing && existing.updatedAt >= (item.updatedAt ?? 0)) continue;
      this.entries.set(key, {
        name: item.name,
        uuid: item.uuid,
        tag: item.tag,
        reason: item.reason,
        evidence: item.evidence,
        source: item.source ?? listName ?? defaultSource,
        confidence: clampConfidence(item.confidence ?? 50),
        addedAt: item.addedAt ?? Date.now(),
        updatedAt: item.updatedAt ?? Date.now(),
        expiresAt: item.expiresAt,
      });
      merged++;
    }
    return merged;
  }

  /** Import and merge lists from URLs. Returns total merged entries. */
  async syncFromUrls(urls: string[]): Promise<number> {
    let total = 0;
    for (const url of urls) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`sync failed ${url} (${response.status})`);
      total += this.importJson(await response.text(), url);
    }
    await this.save().catch(() => {});
    return total;
  }

  lines(limit = 10): string[] {
    const entries = this.list().slice(0, limit);
    if (entries.length === 0) {
      return ["§6[CheatDB] §fempty. Add with /pdb add <player> cheater [reason]"];
    }
    return entries.map(
      (entry) =>
        `§6[CheatDB] §f${entry.name} §e${entry.tag} §7${entry.confidence}% via ${entry.source}` +
        (entry.reason ? ` §7- ${entry.reason}` : ""),
    );
  }
}

function clampConfidence(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
