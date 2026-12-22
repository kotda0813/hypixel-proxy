import type { EventEmitter } from "node:events";
import { createServer, type Client } from "minecraft-protocol";
import { Anticheat } from "./anticheat.ts";
import { TEST_MAP, sendTestMap } from "./test-map.ts";

export interface FakeUpstreamOptions {
  host?: string;
  port?: number;
  version?: string;
  /** Send a simulated lag spike this often. Set 0 to disable. */
  lagSpikeEveryMs?: number;
}

export interface RunningFakeUpstream {
  close(): void;
  receivedChats: string[];
  sendChat(text: string): void;
  simulateLagSpike(): void;
}

const fakePlayers = [
  { UUID: "11111111-1111-1111-1111-111111111111", name: "FakeOpponent", ping: 38 },
  { UUID: "22222222-2222-2222-2222-222222222222", name: "CastleMate", ping: 57 },
  { UUID: "33333333-3333-3333-3333-333333333333", name: "LaggyPlayer", ping: 184 },
];

/**
 * A tiny offline-mode Minecraft server that imitates the parts of Hypixel
 * the proxy cares about: chat, player_info, scoreboard, update_time, and
 * Castle messages. It lets contributors test without a real account.
 */
export function startFakeUpstream(options: FakeUpstreamOptions = {}): RunningFakeUpstream {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 25566;
  const version = options.version ?? "1.8.9";
  const lagSpikeEveryMs = options.lagSpikeEveryMs ?? 15000;

  const server = createServer({
    "online-mode": false,
    keepAlive: false,
    version,
    host,
    port,
    motd: "§6Fake Hypixel §7(proxy test server)",
    "max-players": 80,
    hideErrors: true,
  });

  const clients = new Set<Client>();
  const receivedChats: string[] = [];
  let worldAge = 1000;
  let nextSpikeAt = Date.now() + lagSpikeEveryMs;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const sendChatTo = (client: Client, text: string) => {
    try {
      client.write("chat", {
        message: JSON.stringify({ text }),
        position: 0,
      });
    } catch {
      // Ignore clients that disconnected mid-write.
    }
  };

  const broadcast = (text: string) => {
    for (const client of clients) sendChatTo(client, text);
  };

  const sendTimeUpdate = (ageDelta: number) => {
    worldAge += ageDelta;
    for (const client of clients) {
      try {
        client.write("update_time", { age: [0, worldAge], time: [0, 6000] });
      } catch {
        // Ignore disconnected clients.
      }
    }
  };

  const scheduleTimeUpdate = () => {
    if (closed) return;
    const now = Date.now();
    const spikeDue = lagSpikeEveryMs > 0 && now >= nextSpikeAt;
    const delay = spikeDue ? 2500 : 1000;
    timer = setTimeout(() => {
      // During a spike, 2.5 real seconds pass but only 10 ticks advance.
      sendTimeUpdate(spikeDue ? 10 : 20);
      if (spikeDue) {
        nextSpikeAt = Date.now() + lagSpikeEveryMs;
        broadcast("§7[FakeHypixel] simulated lag spike");
      }
      scheduleTimeUpdate();
    }, delay);
    if (typeof timer === "object" && "unref" in timer) timer.unref();
  };
  scheduleTimeUpdate();

  server.on("login", (client: Client) => {
    clients.add(client);
    const anticheat = new Anticheat({ strict: true });
    fakePlayers.forEach((player, index) => {
      anticheat.setEntityPosition(100 + index, { x: index * 3, y: TEST_MAP.spawn.y, z: 5 });
    });

    client.write("login", {
      entityId: 1,
      gameMode: 0,
      dimension: 0,
      difficulty: 1,
      maxPlayers: 80,
      levelType: "default",
      reducedDebugInfo: false,
    });
    sendTestMap(client);
    client.write("position", { ...TEST_MAP.spawn, yaw: 0, pitch: 0, flags: 0 });
    client.write("spawn_position", { location: { x: 0, y: 66, z: 0 } });
    client.write("update_time", { age: [0, worldAge], time: [0, 6000] });
    client.write("player_info", {
      action: "add_player",
      data: fakePlayers.map((player) => ({
        uuid: player.UUID,
        name: player.name,
        properties: [],
        gamemode: 0,
        ping: player.ping,
      })),
    });
    client.write("scoreboard_objective", {
      name: "fake",
      action: "add_player",
      displayText: "§6BED WARS",
      type: "integer",
    });
    client.write("scoreboard_display_objective", { position: 1, name: "fake" });
    client.write("scoreboard_score", {
      itemName: "§c♥ Heart: ✓",
      action: "add_player",
      scoreName: "fake",
      value: 3,
    });

    sendChatTo(client, "§6[FakeHypixel] §fconnected to the test server");
    sendChatTo(client, "§7Try /lag, /castle, /pwho, /pping, /pstats Steve, and /stats Steve");
    sendChatTo(client, `§6[FakeHypixel] §fmap: ${TEST_MAP.name} §7| anticheat: §cstrict`);
    sendChatTo(client, "§7Anticheat commands: /ac, /ac reset, /ac strict on|off");
    setTimeout(() => sendChatTo(client, "§aYou now have 45 streak points"), 300).unref?.();
    setTimeout(() => sendChatTo(client, "§cYour ♥ bed was destroyed!"), 600).unref?.();
    // Nick-checker scenario: CastleMate is in the tablist, the other is not.
    setTimeout(() => sendChatTo(client, "§eCastleMate has joined (14/16)!"), 900).unref?.();
    setTimeout(() => sendChatTo(client, "§eMysteriousPlayer has joined (15/16)!"), 1200).unref?.();
    // Duels scenario for /pduels.
    setTimeout(() => sendChatTo(client, "§6UHC Duels"), 1500).unref?.();
    setTimeout(() => sendChatTo(client, "§eFakeOpponent has joined (2/2)!"), 1800).unref?.();
    setTimeout(() => sendChatTo(client, "§aThe game has started!"), 2100).unref?.();

    (client as unknown as EventEmitter).on("packet", (data: unknown, meta: { name: string }) => {
      const violations = anticheat.observe(meta.name, data);
      for (const violation of violations) {
        broadcast(
          `§c[Anticheat] §f${client.username} failed §e${violation.check} §7${violation.detail} §cVL=${anticheat.vl}`,
        );
      }
      if (violations.length > 0 && anticheat.shouldKick) {
        client.end(`§c[Anticheat] Kicked: too many violations (VL=${anticheat.vl})`);
      } else if (violations.length > 0 && anticheat.shouldSetback) {
        try {
          client.write("position", { ...TEST_MAP.spawn, yaw: 0, pitch: 0, flags: 0 });
        } catch {
          // Client may already be gone.
        }
      }
    });

    client.on("chat", (data: { message?: string }) => {
      const message = data.message ?? "";
      receivedChats.push(message);
      if (message === "/ac" || message === "/anticheat") {
        for (const line of anticheat.summaryLines(client.username)) sendChatTo(client, line);
        return;
      }
      if (message === "/ac reset") {
        anticheat.reset();
        sendChatTo(client, "§6[Anticheat] §fviolations reset");
        return;
      }
      if (message === "/ac strict on" || message === "/ac strict off") {
        anticheat.strict = message.endsWith("on");
        sendChatTo(client, `§6[Anticheat] §fstrict=${anticheat.strict ? "on" : "off"}`);
        return;
      }
      if (message.startsWith("/stats")) {
        sendChatTo(client, "§6[FakeHypixel] §f/stats reached the server (not intercepted)");
      } else if (message.startsWith("/")) {
        sendChatTo(client, `§6[FakeHypixel] §fserver command received: ${message}`);
      } else if (message) {
        broadcast(`<${client.username}> ${message}`);
      }
    });

    (client as unknown as EventEmitter).on("end", () => clients.delete(client));
    (client as unknown as EventEmitter).on("error", () => clients.delete(client));
  });

  return {
    receivedChats,
    sendChat: broadcast,
    simulateLagSpike() {
      nextSpikeAt = 0;
    },
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      for (const client of clients) client.end("Fake server stopped");
      server.close();
    },
  };
}
