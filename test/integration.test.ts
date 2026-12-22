import { describe, expect, test } from "bun:test";
import { createClient } from "minecraft-protocol";
import { startFakeUpstream } from "../src/fake-upstream.ts";
import { startProxy } from "../src/proxy.ts";
import { chatComponentToPlain } from "../src/text.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("proxy + fake upstream integration", () => {
  test("relays chat, intercepts /lag, and passes /stats to the server", async () => {
    const fake = startFakeUpstream({ port: 25567, lagSpikeEveryMs: 0 });
    const proxy = startProxy({
      listenHost: "127.0.0.1",
      listenPort: 25568,
      upstreamHost: "127.0.0.1",
      upstreamPort: 25567,
      minecraftVersion: "1.8.9",
      localOnlineMode: false,
      upstreamAuth: "offline",
    });

    const received: string[] = [];
    const client = createClient({
      host: "127.0.0.1",
      port: 25568,
      username: "Tester",
      version: "1.8.9",
      auth: "offline",
      keepAlive: false,
      hideErrors: true,
    });
    client.on("chat", (data: { message?: unknown }) => {
      received.push(chatComponentToPlain(data.message));
    });

    try {
      await sleep(1200);
      client.write("chat", { message: "/lag" });
      await sleep(300);
      client.write("chat", { message: "/stats Steve" });
      await sleep(500);
      client.write("chat", { message: "/castle" });
      await sleep(500);

      const all = received.join("\n");
      expect(all).toContain("FakeHypixel");
      expect(all).toContain("[Lag]");
      expect(all).toContain("/stats reached the server");
      expect(all).toContain("[Castle]");
      // Local commands must not reach the upstream server.
      expect(fake.receivedChats).toContain("/stats Steve");
      expect(fake.receivedChats).not.toContain("/lag");
      expect(fake.receivedChats).not.toContain("/castle");
    } finally {
      client.end();
      proxy.close();
      fake.close();
      await sleep(100);
    }
  }, 15000);
});
