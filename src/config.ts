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
  return {
    listenHost: env.PROXY_HOST ?? defaultConfig.listenHost,
    listenPort: Number(env.PROXY_PORT ?? defaultConfig.listenPort),
    upstreamHost: env.UPSTREAM_HOST ?? defaultConfig.upstreamHost,
    upstreamPort: Number(env.UPSTREAM_PORT ?? defaultConfig.upstreamPort),
    minecraftVersion: env.MINECRAFT_VERSION ?? defaultConfig.minecraftVersion,
    localOnlineMode: env.PROXY_LOCAL_ONLINE_MODE !== "false",
    upstreamAuth: env.UPSTREAM_AUTH === "offline" ? "offline" : "microsoft",
  };
}
