import { createClient, createServer, states, type Client } from "minecraft-protocol";
import { CommandRouter } from "./commands.ts";
import { detectFromText } from "./detection.ts";
import { chatComponentToPlain } from "./text.ts";
import type { ProxyConfig } from "./config.ts";
import { emitEvent } from "./events.ts";
import { AUTH_CACHE_DIR, savedUsername } from "./preauth.ts";
import { applySettings, loadSettings } from "./tui.ts";
import { runInterceptors, type PacketInterceptor, type PacketMeta } from "./pipeline.ts";

export interface RunningProxy {
  close(): void;
  commands(): CommandRouter;
}

export function startProxy(
  config: ProxyConfig,
  interceptors: readonly PacketInterceptor[] = [],
): RunningProxy {
  const server = createServer({
    "online-mode": config.localOnlineMode,
    keepAlive: false,
    version: config.minecraftVersion,
    host: config.listenHost,
    port: config.listenPort,
    motd: "§a§lHypixel Proxy §7(local)",
    hideErrors: true,
  });

  let active: { user: Client; upstream: Client } | undefined;
  let currentCommands = new CommandRouter();

  server.on("listening", () => {
    emitEvent({ type: "listening", host: config.listenHost, port: config.listenPort });
  });

  server.on("error", (error: Error) => {
    emitEvent({ type: "error", scope: "server", message: error.message });
  });

  server.on("login", (user: Client) => {
    // A reconnect should win over a stale session.
    active?.user.end("Replaced by a new connection");
    active?.upstream.end();

    emitEvent({ type: "client_connected", username: user.username });

    const upstream = createClient({
      host: config.upstreamHost,
      port: config.upstreamPort,
      username: savedUsername() ?? user.username,
      profilesFolder: AUTH_CACHE_DIR,
      version: config.minecraftVersion,
      auth: config.upstreamAuth,
      onMsaCode: (data: { user_code?: string; verification_uri?: string; message?: string }) => {
        const message =
          data.message ??
          `Microsoft login: open ${data.verification_uri ?? "https://microsoft.com/link"} and enter code ${data.user_code ?? ""}`;
        emitEvent({ type: "msa_code", username: user.username, message });
        sendLocalMessage(`§6[Login] §f${message}`);
      },
      keepAlive: false,
      hideErrors: true,
    });

    active = { user, upstream };
    let upstreamReady = false;
    const sendLocalMessage = (line: string, position: 0 | 2 = 0) => {
      try {
        user.write("chat", {
          message: JSON.stringify({ text: line }),
          position,
        });
      } catch {
        // Local display must never break relaying.
      }
    };
    const commands = new CommandRouter(
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      (name) => sendLocalMessage(`§6[Timer] §e${name} §ffinished`, 2),
      (nick) =>
        sendLocalMessage(
          `§d[Nick] §fPossible nick joined §7(${nick.lobbyCount ?? "?"})`,
        ),
      (text) => sendLocalMessage(text),
      (message) => emitEvent({ type: "script_log", username: user.username, message }),
    );
    applySettings(commands, loadSettings());
    currentCommands = commands;
    void commands.cheatDb.load().then(async () => {
      const urls = (process.env.PROXY_CHEAT_LIST_URLS ?? "")
        .split(",")
        .map((url) => url.trim())
        .filter(Boolean);
      if (urls.length === 0) return;
      const sync = () =>
        commands.cheatDb
          .syncFromUrls(urls)
          .then((merged) =>
            emitEvent({
              type: "script_log",
              username: user.username,
              message: `cheat list synced: ${merged} entries`,
            }),
          )
          .catch(() => {});
      await sync();
      const timer = setInterval(sync, 10 * 60 * 1000);
      user.once("end", () => clearInterval(timer));
    });
    commands.scripts.watchDirectory();
    void commands.scripts.loadAll().then((loaded) => {
      if (loaded.length) {
        emitEvent({ type: "scripts_loaded", username: user.username, count: loaded.length });
      }
    });
    const alertedBlacklist = new Set<string>();
    let lastTabRefresh = 0;

    upstream.once("login", () => {
      upstreamReady = true;
      emitEvent({ type: "upstream_connected", username: user.username });
    });

    user.on("packet", (data: unknown, meta: PacketMeta, buffer: Buffer) => {
      if (meta.name === "chat" && data && typeof data === "object") {
        const message = (data as { message?: unknown }).message;
        if (typeof message === "string") {
          void commands.handleChat(message).then((result) => {
            if (result.handled) {
              for (const line of result.lines) sendLocalMessage(line);
            }
          });
          // Local commands are identified synchronously by prefix; unknown
          // commands still need to reach Hypixel, so only drop known roots.
          if (/^\/(proxy|px|lag|castle|ptimer|pblacklist|pbl|pwho|psession|pping|pstats|pnick|ptab|ptag|pscript|pdb|preplay|preport|pdenick|pduels|pwin|pwins)(\s|$)/i.test(message.trim())) {
            return;
          }
          const scriptCommand = message.trim().slice(1).split(/\s+/)[0]?.toLowerCase();
          if (scriptCommand && commands.scripts.hasCommand(scriptCommand)) {
            return;
          }
        }
      }

      const decision = runInterceptors(interceptors, data, meta, "serverbound", (error) => {
        emitEvent({
          type: "error",
          scope: "serverbound_interceptor",
          message: error instanceof Error ? error.message : String(error),
        });
      });

      if (decision.action === "drop") return;
      commands.session.observeServerbound(buffer.length);
      if (decision.action === "replace") upstream.write(meta.name, decision.data);
      else upstream.writeRaw(buffer);
    });

    upstream.on("packet", (data: unknown, meta: PacketMeta, buffer: Buffer) => {
      // minecraft-protocol handles login-state packets for both connections.
      if (meta.state !== states.PLAY) return;

      const decision = runInterceptors(interceptors, data, meta, "clientbound", (error) => {
        emitEvent({
          type: "error",
          scope: "clientbound_interceptor",
          message: error instanceof Error ? error.message : String(error),
        });
      });

      if (decision.action === "drop") return;
      if (decision.action === "replace") user.write(meta.name, decision.data);
      else user.writeRaw(buffer);

      commands.session.observeClientbound(meta.name, data, buffer.length);
      if (meta.name === "player_info") {
        for (const denicked of commands.denicker.observePlayerInfo(data)) {
          sendLocalMessage(
            `§6[Denick] §e${denicked.displayedName} §7is §f${denicked.realName}`,
          );
        }
      }
      commands.scripts.emitPacket(meta.name, data);
      if (meta.name === "chat" && data && typeof data === "object") {
        const plain = chatComponentToPlain((data as { message?: unknown }).message);
        const replay =
          commands.replays.observeComponent((data as { message?: unknown }).message) ??
          (plain ? commands.replays.observeText(plain) : undefined);
        if (replay) {
          sendLocalMessage(`§6[Replay] §fcaptured §e${replay.command}`);
        }
        if (plain) {
          detectFromText(plain, commands.castle);
          const duelsEvent = commands.duels.observeText(plain, user.username);
          if (duelsEvent) sendLocalMessage(`§6[Duels] §f${duelsEvent}`);
          commands.nickChecker.observeChat(plain, user.username);
          commands.scripts.emitChat(plain);
        }
      }
      if (meta.name.startsWith("scoreboard_")) {
        for (const line of commands.session.scoreboardLines) {
          detectFromText(line, commands.castle);
        }
      }
      for (const player of commands.session.roster.values()) {
        if (!player.name || alertedBlacklist.has(player.uuid)) continue;
        const dbEntry = commands.cheatDb.get(player.name);
        if (dbEntry && (dbEntry.tag === "cheater" || dbEntry.tag === "sniper")) {
          alertedBlacklist.add(player.uuid);
          sendLocalMessage(
            `§c[CheatDB] §f${player.name} §e${dbEntry.tag} §7${dbEntry.confidence}% via ${dbEntry.source}` +
              (dbEntry.reason ? ` §7- ${dbEntry.reason}` : ""),
          );
          continue;
        }
        const entry = commands.blacklist.get(player.name);
        if (entry) {
          alertedBlacklist.add(player.uuid);
          sendLocalMessage(
            `§c[Blacklist] §f${player.name} is in this lobby${entry.note ? ` §7- ${entry.note}` : ""}`,
          );
        }
      }
      commands.nickChecker.check(
        [...commands.session.roster.values()]
          .map((player) => player.name)
          .filter((name): name is string => Boolean(name)),
      );
      const now = Date.now();
      if (meta.name === "player_info" || now - lastTabRefresh > 3000) {
        lastTabRefresh = now;
        const packet = commands.tabTags.buildPacket(commands.session.roster.values(), {
          isBlacklisted: (name) => Boolean(commands.blacklist.get(name)),
          isPossibleNick: (name) =>
            commands.nickChecker.possibleNicks.some(
              (nick) => nick.name.toLowerCase() === name.toLowerCase(),
            ),
          cachedStats: (name) => commands.stats.peekCached(name),
          dbTag: (name) => {
            const entry = commands.cheatDb.get(name);
            return entry ? { tag: entry.tag, confidence: entry.confidence } : undefined;
          },
        });
        if (packet) {
          try {
            user.write("player_info", packet);
          } catch {
            // Tab tags are cosmetic; never break relaying.
          }
        }
      }
      const spike = commands.lag.observePacket(meta.name, data);
      if (spike && commands.lagAlerts) {
        const tps =
          spike.estimatedTps === undefined ? "?" : spike.estimatedTps.toFixed(1);
        sendLocalMessage(
          `§c⚠ Lag spike §7gap=${spike.gapMs}ms TPS≈${tps} (${spike.severity})`,
          2,
        );
      }
    });

    user.on("end", (reason?: string) => {
      emitEvent({ type: "client_disconnected", username: user.username, reason });
      upstream.end();
      if (active?.user === user) active = undefined;
    });

    upstream.on("end", (reason?: string) => {
      emitEvent({ type: "upstream_disconnected", username: user.username, reason });
      user.end(
        upstreamReady
          ? "Proxy lost connection to Hypixel"
          : "Proxy could not connect to Hypixel. Check the launcher log and try again.",
      );
      if (active?.upstream === upstream) active = undefined;
    });

    user.on("error", (error: Error) => {
      emitEvent({ type: "error", scope: "client", message: error.message });
    });

    upstream.on("error", (error: Error) => {
      emitEvent({ type: "error", scope: "upstream", message: error.message });
    });
  });

  return {
    commands: () => currentCommands,
    close() {
      active?.user.end("Proxy stopped");
      active?.upstream.end();
      server.close();
    },
  };
}
