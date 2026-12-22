import { describe, expect, test } from "bun:test";
import { Anticheat } from "../src/anticheat.ts";
import { TEST_MAP, buildTestMapChunks } from "../src/test-map.ts";

describe("Anticheat", () => {
  test("flags speed and invalid position", () => {
    const ac = new Anticheat();
    ac.observe("position", { x: 0, y: 66, z: 0, onGround: true }, 0);
    const speed = ac.observe("position", { x: 10, y: 66, z: 0, onGround: true }, 100);
    expect(speed.some((v) => v.check === "Speed")).toBe(true);
    const invalid = ac.observe("position", { x: Number.NaN, y: 66, z: 0 }, 200);
    expect(invalid.some((v) => v.check === "InvalidPosition")).toBe(true);
  });

  test("flags autoclicker and reach", () => {
    const ac = new Anticheat();
    ac.setEntityPosition(100, { x: 10, y: 66, z: 0 });
    ac.observe("position", { x: 0, y: 66, z: 0, onGround: true }, 0);
    let checks: string[] = [];
    for (let i = 0; i < 25; i++) {
      checks = checks.concat(
        ac.observe("use_entity", { target: 100, mouse: 1 }, 100 + i * 10).map((v) => v.check),
      );
    }
    expect(checks).toContain("Reach");
    expect(checks).toContain("AutoClicker");
  });

  test("normal movement does not flag", () => {
    const ac = new Anticheat();
    for (let i = 0; i < 20; i++) {
      const violations = ac.observe(
        "position",
        { x: i * 0.28, y: 66, z: 0, onGround: true },
        i * 50,
      );
      expect(violations).toHaveLength(0);
    }
  });
});

describe("test map", () => {
  test("builds 16 chunks with beds and generators", () => {
    const chunks = buildTestMapChunks();
    expect(chunks).toHaveLength(16);
    expect(TEST_MAP.beds).toHaveLength(6);
    expect(TEST_MAP.generators).toHaveLength(5);
    for (const { chunk } of chunks) {
      expect(chunk.dump().length).toBeGreaterThan(0);
      expect(chunk.getMask()).not.toBe(0);
    }
  });
});
