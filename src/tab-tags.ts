import type { RosterPlayer } from "./session.ts";
import type { PlayerStats } from "./stats.ts";
import { stripFormatting } from "./text.ts";

export type ManualTag = "cheater" | "sniper" | "sus" | "legit" | "friend";

export interface TabTagContext {
  isBlacklisted(name: string): boolean;
  isPossibleNick(name: string): boolean;
  cachedStats(name: string): PlayerStats | undefined;
  dbTag?(name: string): { tag: ManualTag; confidence: number } | undefined;
}

const TAG_LABELS: Record<ManualTag, string> = {
  cheater: "§c§l[CHEATER]",
  sniper: "§4§l[SNIPER]",
  sus: "§6[SUS]",
  legit: "§a[LEGIT]",
  friend: "§b[FRIEND]",
};

/**
 * OneClient-style tablist tags: appends cheat/blacklist/nick/stats info to
 * player names in the tab list by sending local player_info
 * update_display_name packets. Only the local client sees the changes.
 */
export class TabTags {
  enabled = true;
  private manual = new Map<string, ManualTag>();

  setTag(name: string, tag: ManualTag): void {
    this.manual.set(name.toLowerCase(), tag);
  }

  removeTag(name: string): boolean {
    return this.manual.delete(name.toLowerCase());
  }

  getTag(name: string): ManualTag | undefined {
    return this.manual.get(name.toLowerCase());
  }

  listTags(): Array<{ name: string; tag: ManualTag }> {
    return [...this.manual.entries()].map(([name, tag]) => ({ name, tag }));
  }

  /** Tag suffix for one player, or empty string when nothing applies. */
  suffixFor(name: string, context: TabTagContext): string {
    const parts: string[] = [];
    const manual = this.getTag(name);
    if (manual) parts.push(TAG_LABELS[manual]);
    const db = context.dbTag?.(name);
    if (db && db.tag !== manual) {
      parts.push(`${TAG_LABELS[db.tag]}§7(${db.confidence}%)`);
    }
    if (context.isBlacklisted(name)) parts.push("§4[BLACKLIST]");
    if (context.isPossibleNick(name)) parts.push("§d[NICK?]");
    const stats = context.cachedStats(name);
    if (stats) {
      if (stats.bedwarsFkdr !== undefined) {
        const color = stats.bedwarsFkdr >= 5 ? "§c" : stats.bedwarsFkdr >= 2 ? "§e" : "§7";
        parts.push(`${color}[FKDR ${stats.bedwarsFkdr.toFixed(1)}]`);
      }
      if (stats.duelsWlr !== undefined) {
        parts.push(`§7[WLR ${stats.duelsWlr.toFixed(1)}]`);
      }
    }
    return parts.length ? " " + parts.join(" ") : "";
  }

  /**
   * Build a player_info update_display_name packet for every roster player
   * who has tags. Returns undefined when disabled or nothing to show.
   */
  buildPacket(
    roster: Iterable<RosterPlayer>,
    context: TabTagContext,
  ): { action: string; data: Array<{ uuid: string; displayName: string }> } | undefined {
    if (!this.enabled) return undefined;
    const data: Array<{ uuid: string; displayName: string }> = [];
    for (const player of roster) {
      if (!player.name) continue;
      const suffix = this.suffixFor(player.name, context);
      if (!suffix) continue;
      const base = baseDisplayText(player.displayName, player.name);
      data.push({
        uuid: player.uuid,
        displayName: JSON.stringify({ text: base + suffix }),
      });
    }
    if (data.length === 0) return undefined;
    return { action: "update_display_name", data };
  }
}

/** Extract plain text (with § codes) from a JSON chat component display name. */
export function baseDisplayText(displayName: string | undefined, fallback: string): string {
  if (!displayName) return fallback;
  try {
    const parsed = JSON.parse(displayName) as {
      text?: string;
      extra?: Array<{ text?: string }>;
    };
    const text =
      (parsed.text ?? "") + (parsed.extra ?? []).map((part) => part.text ?? "").join("");
    return text.trim() ? text : fallback;
  } catch {
    return stripFormatting(displayName).trim() ? displayName : fallback;
  }
}
