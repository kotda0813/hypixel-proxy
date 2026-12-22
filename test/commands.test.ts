import { describe, expect, test } from "bun:test";
import { CommandRouter } from "../src/commands.ts";

describe("CommandRouter", () => {
  test("handles local lag commands", async () => {
    const router = new CommandRouter();
    const result = await router.handleChat("/lag alerts off");
    expect(result.handled).toBe(true);
    expect(router.lagAlerts).toBe(false);
  });

  test("handles Castle bed and alive commands", async () => {
    const router = new CommandRouter();
    expect((await router.handleChat("/castle bed enemy heart broken")).handled).toBe(true);
    expect((await router.handleChat("/castle alive own 37")).handled).toBe(true);
    const status = await router.handleChat("/castle");
    expect(status.lines.join("\n")).toContain("37");
    expect(status.lines.join("\n")).toContain("♥heart");
  });

  test("passes unknown server commands through", async () => {
    const router = new CommandRouter();
    expect((await router.handleChat("/play duels")).handled).toBe(false);
    expect((await router.handleChat("hello")).handled).toBe(false);
    // Hypixel owns /stats, so the proxy command is /pstats.
    expect((await router.handleChat("/stats Steve")).handled).toBe(false);
    expect((await router.handleChat("/pstats Steve")).handled).toBe(true);
  });
});
