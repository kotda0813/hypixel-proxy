import { describe, expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheatDb } from "../src/cheat-db.ts";

describe("CheatDb", () => {
  test("add, check, expire, export/import merge", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cheat-db-"));
    const db = new CheatDb(join(dir, "db.json"));
    db.add({ name: "BadGuy", tag: "cheater", reason: "reach", confidence: 95 });
    db.add({ name: "OldSus", tag: "sus", expiresInDays: -1 });
    expect(db.get("badguy")?.tag).toBe("cheater");
    expect(db.get("OldSus")).toBeUndefined();
    expect(db.stats().cheater).toBe(1);

    await db.save();
    const other = new CheatDb(join(dir, "other.json"));
    expect(await other.load()).toBe(0);
    const merged = other.importJson(db.exportJson("test-list"), "test");
    expect(merged).toBe(1);
    expect(other.get("BadGuy")?.reason).toBe("reach");

    // Older import does not overwrite newer local entry
    other.add({ name: "BadGuy", tag: "legit", confidence: 100 });
    other.importJson(db.exportJson("test-list"), "test");
    expect(other.get("BadGuy")?.tag).toBe("legit");
  });
});
