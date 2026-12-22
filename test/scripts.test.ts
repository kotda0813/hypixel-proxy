import { describe, expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ScriptEngine } from "../src/scripts.ts";

describe("ScriptEngine", () => {
  test("loads scripts, runs commands, emits chat", async () => {
    const dir = await mkdtemp(join(tmpdir(), "proxy-scripts-"));
    await writeFile(
      join(dir, "hello.ts"),
      `export default (api) => {
         api.command("hello", (args) => ["hi " + (args[0] ?? "world")]);
         api.onChat((text) => { if (text === "gg") api.sendMessage("gg!"); });
       };`,
    );
    await writeFile(join(dir, "broken.ts"), `export default () => { throw new Error("boom"); };`);

    const messages: string[] = [];
    const engine = new ScriptEngine(dir, (text) => messages.push(text));
    const loaded = await engine.loadAll();

    expect(loaded).toHaveLength(2);
    expect(loaded.find((script) => script.file === "hello.ts")?.commands).toEqual(["hello"]);
    expect(loaded.find((script) => script.file === "broken.ts")?.error).toContain("boom");
    expect(engine.hasCommand("hello")).toBe(true);
    expect(await engine.runCommand("hello", ["SHO"])).toEqual(["hi SHO"]);
    engine.emitChat("gg");
    expect(messages).toEqual(["gg!"]);
  });

  test("missing directory loads nothing", async () => {
    const engine = new ScriptEngine(join(tmpdir(), "does-not-exist-proxy-scripts"));
    expect(await engine.loadAll()).toEqual([]);
  });
});
