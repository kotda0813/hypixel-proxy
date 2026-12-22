import { describe, expect, test } from "bun:test";
import { CommandRouter } from "../src/commands.ts";
import { CastleTracker } from "../src/castle.ts";
import { detectFromText } from "../src/detection.ts";
import { SessionTracker } from "../src/session.ts";
import { StatsService } from "../src/stats.ts";
import { TimerManager } from "../src/timers.ts";

describe("features", () => {
  test("tracks roster and ping", () => {
    const session = new SessionTracker();
    session.observeClientbound("player_info", {
      action: 0,
      data: [{ UUID: "abc", name: "Steve", ping: 42 }],
    });
    expect(session.findPlayer("steve")?.ping).toBe(42);
    expect(session.rosterLines().join("\n")).toContain("Steve");
  });

  test("timers list and cancel", () => {
    const timers = new TimerManager();
    timers.start("diamond", 30, 1000);
    expect(timers.lines(11000).join("\n")).toContain("20s");
    expect(timers.cancel("diamond")).toBe(true);
  });

  test("blacklist and timer commands", async () => {
    const router = new CommandRouter();
    expect((await router.handleChat("/pblacklist add Steve suspicious")).handled).toBe(true);
    expect((await router.handleChat("/pblacklist list")).lines.join("\n")).toContain("Steve");
    expect((await router.handleChat("/ptimer start pearl 16")).handled).toBe(true);
    expect((await router.handleChat("/ptimer list")).lines.join("\n")).toContain("pearl");
  });

  test("detects Castle streak points and bed loss", () => {
    const castle = new CastleTracker();
    detectFromText("You now have 45 streak points", castle);
    detectFromText("Your ♥ bed was destroyed", castle);
    const summary = castle.summaryLines().join("\n");
    expect(summary).toContain("45");
    expect(summary).toContain("§c♥heart");
  });

  test("stats lookup uses cache", async () => {
    let calls = 0;
    const fetchFn = async (input: string | URL | Request) => {
      calls++;
      const url = String(input);
      if (url.includes("minecraftservices")) {
        return Response.json({ id: "abc", name: "Steve" });
      }
      return Response.json({
        success: true,
        player: {
          displayname: "Steve",
          networkExp: 10000,
          stats: {
            Duels: { wins: 10, losses: 5 },
            Bedwars: { wins_bedwars: 3, final_kills_bedwars: 20, final_deaths_bedwars: 10 },
          },
        },
      });
    };
    const stats = new StatsService("test-key", fetchFn as typeof fetch);
    expect((await stats.lookup("Steve")).duelsWlr).toBe(2);
    expect((await stats.lookup("steve")).bedwarsFkdr).toBe(2);
    expect(calls).toBe(2);
  });
});
