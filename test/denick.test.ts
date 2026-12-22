import { describe, expect, test } from "bun:test";
import { Denicker } from "../src/denick.ts";

function textures(profileName: string) {
  return Buffer.from(
    JSON.stringify({ profileId: "abc123", profileName, textures: {} }),
  ).toString("base64");
}

describe("Denicker", () => {
  test("own-skin nick reveals real name, normal player does not", () => {
    const denicker = new Denicker();
    const found = denicker.observePlayerInfo({
      action: "add_player",
      data: [
        {
          name: "RandomNick123",
          properties: [{ name: "textures", value: textures("RealPlayer") }],
        },
        {
          name: "NormalGuy",
          properties: [{ name: "textures", value: textures("NormalGuy") }],
        },
      ],
    });
    expect(found).toHaveLength(1);
    expect(found[0].realName).toBe("RealPlayer");
    expect(denicker.lookup("RandomNick123")?.via).toBe("skin");
    expect(denicker.lookup("NormalGuy")).toBeUndefined();
  });

  test("manual mapping", () => {
    const denicker = new Denicker();
    denicker.setManual("SomeNick", "KnownPlayer");
    expect(denicker.lookup("somenick")?.realName).toBe("KnownPlayer");
  });
});
