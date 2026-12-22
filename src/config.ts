import { existsSync, readFileSync } from "node:fs";

export interface ProxyConfig {
  listenHost: string;
  listenPort: number;
  upstreamHost: string;
  upstreamPort: number;
  minecraftVersion: string;
  /** Local server online-mode. Disable only for the fake test server. */
  localOnlineMode: boolean;
  /** Upstream auth. Use "offline" only against the fake test server. */
  upstreamAuth: "microsoft" | "offline";
}

export const defaultConfig: ProxyConfig = {
  listenHost: "127.0.0.1",
  listenPort: 25565,
  upstreamHost: "mc.hypixel.net",
  upstreamPort: 25565,
  minecraftVersion: "1.8.9",
  localOnlineMode: true,
  upstreamAuth: "microsoft",
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ProxyConfig {
  // Optional data/config.json; environment variables win over the file.
  let file: Partial<ProxyConfig> = {};
  try {
    const path = env.PROXY_CONFIG ?? "data/config.json";
    if (existsSync(path)) file = JSON.parse(readFileSync(path, "utf8")) as Partial<ProxyConfig>;
  } catch {}
  return {
    ...file,
    listenHost: env.PROXY_HOST ?? file.listenHost ?? defaultConfig.listenHost,
    listenPort: Number(env.PROXY_PORT ?? file.listenPort ?? defaultConfig.listenPort),
    upstreamHost: env.UPSTREAM_HOST ?? file.upstreamHost ?? defaultConfig.upstreamHost,
    upstreamPort: Number(env.UPSTREAM_PORT ?? file.upstreamPort ?? defaultConfig.upstreamPort),
    minecraftVersion: env.MINECRAFT_VERSION ?? file.minecraftVersion ?? defaultConfig.minecraftVersion,
    localOnlineMode: env.PROXY_LOCAL_ONLINE_MODE !== "false",
    upstreamAuth: env.UPSTREAM_AUTH === "offline" ? "offline" : "microsoft",
  };
}
