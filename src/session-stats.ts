import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

export interface MatchRecord {
  at: string;
  game: string;
  mode?: string;
  opponent?: string;
  result: "win" | "loss";
}

export interface SessionStats {
  wins: number;
  losses: number;
  winRate: number;
  currentStreak: number;
  bestStreak: number;
  byMode: Record<string, { wins: number; losses: number }>;
  recent: MatchRecord[];
}

/**
 * Win/loss session statistics persisted as JSON Lines match log
 * (data/match-log.jsonl). Stats are computed from the log, so they
 * survive restarts and can be inspected directly.
 */
export class SessionStatsStore {
  constructor(private readonly path = process.env.PROXY_MATCH_LOG ?? "data/match-log.jsonl") {}

  record(match: Omit<MatchRecord, "at">, now = new Date()): MatchRecord {
    const entry: MatchRecord = { at: now.toISOString(), ...match };
    mkdirSync(dirname(this.path), { recursive: true });
    appendFileSync(this.path, `${JSON.stringify(entry)}\n`);
    return entry;
  }

  load(): MatchRecord[] {
    if (!existsSync(this.path)) return [];
    return readFileSync(this.path, "utf8")
      .split("\n")
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as MatchRecord];
        } catch {
          return [];
        }
      });
  }

  stats(sinceMs?: number): SessionStats {
    const all = this.load();
    const matches = sinceMs
      ? all.filter((match) => Date.parse(match.at) >= sinceMs)
      : all;
    let wins = 0;
    let losses = 0;
    let streak = 0;
    let best = 0;
    const byMode: SessionStats["byMode"] = {};
    for (const match of matches) {
      const key = match.mode ?? match.game;
      byMode[key] ??= { wins: 0, losses: 0 };
      if (match.result === "win") {
        wins++;
        byMode[key].wins++;
        streak = streak > 0 ? streak + 1 : 1;
        best = Math.max(best, streak);
      } else {
        losses++;
        byMode[key].losses++;
        streak = streak < 0 ? streak - 1 : -1;
      }
    }
    const total = wins + losses;
    return {
      wins,
      losses,
      winRate: total ? wins / total : 0,
      currentStreak: streak,
      bestStreak: best,
      byMode,
      recent: matches.slice(-10).reverse(),
    };
  }

  summaryLines(sinceMs?: number): string[] {
    const stats = this.stats(sinceMs);
    const streak =
      stats.currentStreak > 0
        ? `§a${stats.currentStreak} win streak`
        : stats.currentStreak < 0
          ? `§c${-stats.currentStreak} loss streak`
          : "§7no streak";
    const lines = [
      `§6[Stats] §a${stats.wins}W §c${stats.losses}L §fwinrate §e${(stats.winRate * 100).toFixed(1)}% §f${streak} §7best §e${stats.bestStreak}`,
    ];
    for (const [mode, record] of Object.entries(stats.byMode)) {
      lines.push(`§6[Stats] §f${mode} §a${record.wins}W §c${record.losses}L`);
    }
    for (const match of stats.recent.slice(0, 5)) {
      lines.push(
        `§7${match.at.slice(5, 16).replace("T", " ")} ${match.result === "win" ? "§aWIN" : "§cLOSS"} §f${match.mode ?? match.game}${match.opponent ? ` vs ${match.opponent}` : ""}`,
      );
    }
    if (stats.wins + stats.losses === 0) {
      lines.push("§7no matches recorded yet (data/match-log.jsonl)");
    }
    return lines;
  }
}
