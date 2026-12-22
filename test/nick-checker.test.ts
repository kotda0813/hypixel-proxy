import { describe, expect, test } from "bun:test";
import { NickChecker } from "../src/nick-checker.ts";

describe("NickChecker", () => {
  test("flags a joined player missing from the tablist", () => {
    const found: string[] = [];
    const checker = new NickChecker((nick) => found.push(nick.name));
    checker.observeChat("§eMysteriousPlayer has joined (15/16)!", "Tester", 0);
    expect(checker.check(["CastleMate"], 500)).toHaveLength(0); // grace period
    const result = checker.check(["CastleMate"], 1500);
    expect(result).toHaveLength(1);
    expect(found).toEqual(["MysteriousPlayer"]);
    expect(checker.lines().join("\n")).toContain("15/16");
  });

  test("does not flag a player present in the tablist", () => {
    const checker = new NickChecker();
    checker.observeChat("CastleMate has joined (14/16)!", "Tester", 0);
    expect(checker.check(["castlemate"], 2000)).toHaveLength(0);
    expect(checker.possibleNicks).toHaveLength(0);
  });

  test("ignores own join and unrelated chat", () => {
    const checker = new NickChecker();
    expect(checker.observeChat("Tester has joined (1/16)!", "Tester", 0)).toBe(false);
    expect(checker.observeChat("hello world", "Tester", 0)).toBe(false);
    expect(checker.check([], 5000)).toHaveLength(0);
  });
});
