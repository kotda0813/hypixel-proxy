import { stripFormatting } from "./text.ts";

export interface PossibleNick {
  name: string;
  lobbyCount?: string;
  joinedAt: number;
}

const joinPattern = /^(\S+) has joined \((\d+\/\d+)\)!$/;

/**
 * Detects possible Hypixel nicknames in a lobby.
 *
 * When a player joins, Hypixel announces "Name has joined (n/m)!" in chat.
 * A nicked player's announced name does not appear in the tablist
 * (player_info) under that name, so after a short grace period we compare
 * the announced name against the roster. A mismatch means a possible nick.
 *
 * Clean-room implementation of the idea; no code copied from other mods.
 */
export class NickChecker {
  enabled = true;
  possibleNicks: PossibleNick[] = [];
  private pending = new Map<string, PossibleNick>();

  constructor(
    private readonly onPossibleNick: (nick: PossibleNick) => void = () => {},
    private readonly graceMs = 1000,
  ) {}

  observeChat(rawText: string, ownName: string | undefined, now = Date.now()): boolean {
    if (!this.enabled) return false;
    const text = stripFormatting(rawText).trim();
    const match = text.match(joinPattern);
    if (!match) return false;
    const [, name, lobbyCount] = match;
    if (ownName && name.toLowerCase() === ownName.toLowerCase()) return false;
    this.pending.set(name.toLowerCase(), { name, lobbyCount, joinedAt: now });
    return true;
  }

  /**
   * Check pending joins against current roster names. Call periodically
   * (for example on every clientbound packet) with the roster snapshot.
   */
  check(rosterNames: Iterable<string>, now = Date.now()): PossibleNick[] {
    if (!this.enabled || this.pending.size === 0) return [];
    const roster = new Set([...rosterNames].map((name) => stripFormatting(name).toLowerCase()));
    const found: PossibleNick[] = [];
    for (const [key, pending] of this.pending) {
      if (now - pending.joinedAt < this.graceMs) continue;
      this.pending.delete(key);
      if (!roster.has(key)) {
        this.possibleNicks.push(pending);
        if (this.possibleNicks.length > 50) this.possibleNicks.shift();
        found.push(pending);
        this.onPossibleNick(pending);
      }
    }
    return found;
  }

  /** Manual check: is this name present in the roster? */
  isInRoster(name: string, rosterNames: Iterable<string>): boolean {
    const lower = name.toLowerCase();
    for (const rosterName of rosterNames) {
      if (stripFormatting(rosterName).toLowerCase() === lower) return true;
    }
    return false;
  }

  reset(): void {
    this.pending.clear();
    this.possibleNicks = [];
  }

  lines(): string[] {
    if (this.possibleNicks.length === 0) {
      return [`§6[Nick] §fno possible nicks detected §7(enabled=${this.enabled ? "on" : "off"})`];
    }
    return this.possibleNicks
      .slice(-8)
      .map(
        (nick) =>
          `§d[Nick] §fPossible nick joined §7(${nick.lobbyCount ?? "?"}) §8announced as ${nick.name}`,
      );
  }
}
