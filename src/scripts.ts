import { readdir } from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync, watch, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * User script API. Drop .ts/.js/.mjs files into the scripts directory
 * (default ./scripts, override with PROXY_SCRIPTS_DIR) and they are loaded
 * on startup and with /pscript reload.
 *
 * A script default-exports a function receiving the API:
 *
 *   export default (api) => {
 *     api.onChat((text) => { if (text.includes("gg")) api.sendMessage("§agg!"); });
 *     api.command("hello", (args) => [`§eHello ${args[0] ?? "world"}!`]);
 *     api.onPacket("chat", (data) => api.log(JSON.stringify(data)));
 *   };
 *
 * Scripts run with full local trust (same as any mod): only install
 * scripts you trust. Errors are isolated per handler and never break
 * packet relaying.
 */
export interface ScriptApi {
  /** Register a local chat command, e.g. api.command("hello", ...) -> /hello */
  command(
    name: string,
    handler: (args: string[]) => string[] | Promise<string[]> | void,
  ): void;
  /** Observe incoming chat as plain text. */
  onChat(handler: (plainText: string) => void): void;
  /** Observe clientbound packets by name ("*" for all). Read-only. */
  onPacket(name: string, handler: (data: unknown) => void): void;
  /** Send a local chat message to the player (not to the server). */
  sendMessage(text: string): void;
  /** Structured log line. */
  log(message: string): void;
}

export interface LoadedScript {
  file: string;
  commands: string[];
  error?: string;
  enabled: boolean;
  name?: string;
  description?: string;
}

type CommandHandler = (args: string[]) => Promise<string[]>;

export class ScriptEngine {
  private commands = new Map<string, CommandHandler>();
  private chatHandlers: Array<(text: string) => void> = [];
  private packetHandlers = new Map<string, Array<(data: unknown) => void>>();
  loaded: LoadedScript[] = [];
  private disabled = new Set<string>(
    (() => {
      try {
        const path = process.env.PROXY_MODULES_STATE ?? "data/modules.json";
        return existsSync(path)
          ? ((JSON.parse(readFileSync(path, "utf8")) as { disabled?: string[] }).disabled ?? [])
          : [];
      } catch {
        return [];
      }
    })(),
  );

  isEnabled(file: string): boolean {
    return !this.disabled.has(file);
  }

  async setEnabled(file: string, enabled: boolean): Promise<void> {
    if (enabled) this.disabled.delete(file);
    else this.disabled.add(file);
    const path = process.env.PROXY_MODULES_STATE ?? "data/modules.json";
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ disabled: [...this.disabled] }, null, 2));
    await this.loadAll();
  }

  constructor(
    readonly directory = process.env.PROXY_SCRIPTS_DIR ?? join(process.cwd(), "scripts"),
    private readonly sendMessage: (text: string) => void = () => {},
    private readonly log: (message: string) => void = () => {},
  ) {}

  async loadAll(): Promise<LoadedScript[]> {
    this.commands.clear();
    this.chatHandlers = [];
    this.packetHandlers.clear();
    this.loaded = [];

    let files: string[];
    try {
      files = (await readdir(this.directory))
        .filter((file) => /\.(ts|js|mjs)$/.test(file) && !file.startsWith("_"))
        .sort();
    } catch {
      return this.loaded; // No scripts directory yet: fine.
    }

    for (const file of files) {
      if (!this.isEnabled(file)) {
        this.loaded.push({ file, commands: [], enabled: false });
        continue;
      }
      const before = new Set(this.commands.keys());
      try {
        const url = pathToFileURL(join(this.directory, file));
        url.searchParams.set("reload", String(Date.now()));
        const module = (await import(url.href)) as {
          default?: (api: ScriptApi) => void | Promise<void>;
          meta?: { name?: string; description?: string };
        };
        if (typeof module.default !== "function") {
          throw new Error("script must default-export a function");
        }
        await module.default(this.apiFor(file));
        this.loaded.push({
          file,
          commands: [...this.commands.keys()].filter((name) => !before.has(name)),
          enabled: true,
          name: module.meta?.name,
          description: module.meta?.description,
        });
      } catch (error) {
        this.loaded.push({
          file,
          commands: [],
          enabled: true,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return this.loaded;
  }

  private apiFor(file: string): ScriptApi {
    return {
      command: (name, handler) => {
        const key = name.toLowerCase().replace(/^\//, "");
        this.commands.set(key, async (args) => (await handler(args)) ?? []);
      },
      onChat: (handler) => this.chatHandlers.push(handler),
      onPacket: (name, handler) => {
        const list = this.packetHandlers.get(name) ?? [];
        list.push(handler);
        this.packetHandlers.set(name, list);
      },
      sendMessage: (text) => this.sendMessage(text),
      log: (message) => this.log(`[script:${file}] ${message}`),
    };
  }

  hasCommand(name: string): boolean {
    return this.commands.has(name.toLowerCase());
  }

  async runCommand(name: string, args: string[]): Promise<string[] | undefined> {
    const handler = this.commands.get(name.toLowerCase());
    if (!handler) return undefined;
    try {
      return await handler(args);
    } catch (error) {
      return [`§c[Script] /${name} failed: ${error instanceof Error ? error.message : error}`];
    }
  }

  emitChat(plainText: string): void {
    for (const handler of this.chatHandlers) {
      try {
        handler(plainText);
      } catch (error) {
        this.log(`[script] onChat error: ${error instanceof Error ? error.message : error}`);
      }
    }
  }

  emitPacket(name: string, data: unknown): void {
    for (const key of [name, "*"]) {
      for (const handler of this.packetHandlers.get(key) ?? []) {
        try {
          handler(data);
        } catch (error) {
          this.log(`[script] onPacket error: ${error instanceof Error ? error.message : error}`);
        }
      }
    }
  }

  /** Watch the modules directory and hot-reload on changes. */
  watchDirectory(): void {
    if (!existsSync(this.directory)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      watch(this.directory, () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          void this.loadAll().then(() =>
            this.log(`[modules] hot-reloaded (${this.loaded.length} modules)`),
          );
        }, 300);
      }).unref?.();
    } catch {}
  }

  summaryLines(): string[] {
    if (this.loaded.length === 0) {
      return [
        `§6[Script] §fno scripts loaded §7(dir: ${this.directory})`,
        "§7Drop .ts/.js files there and run /pscript reload",
      ];
    }
    return this.loaded.map((script) =>
      script.error
        ? `§6[Script] §c${script.file} failed: ${script.error}`
        : `§6[Script] §a${script.file} §7commands: ${script.commands.map((c) => "/" + c).join(" ") || "-"}`,
    );
  }
}
