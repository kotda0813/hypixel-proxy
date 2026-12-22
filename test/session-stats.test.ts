import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SessionStatsStore } from "../src/session-stats.ts";

describe("SessionStatsStore", () => {
  test("records matches to log and computes stats", () => {
    const path = join(mkdtempSync(join(tmpdir(), "stats-")), "match-log.jsonl");
    const store = new SessionStatsStore(path);
    store.record({ game: "Duels", mode: "UHC", opponent: "A", result: "win" });
    store.record({ game: "Duels", mode: "UHC", opponent: "B", result: "win" });
    store.record({ game: "Duels", mode: "Sumo", opponent: "C", result: "loss" });
    const stats = new SessionStatsStore(path).stats();
    expect(stats.wins).toBe(2);
    expect(stats.losses).toBe(1);
    expect(stats.bestStreak).toBe(2);
    expect(stats.currentStreak).toBe(-1);
    expect(stats.byMode.UHC.wins).toBe(2);
    expect(store.summaryLines().join("\n")).toContain("2W");
  });
});
