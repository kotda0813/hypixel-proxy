import { loadConfig } from "./config.ts";
import { startProxy } from "./proxy.ts";
import { startTui } from "./tui.ts";
import { startFakeUpstream } from "./fake-upstream.ts";

const testMode = process.argv.includes("--test") || process.argv.includes("--test-mode");
const config = loadConfig();
let fake: ReturnType<typeof startFakeUpstream> | undefined;
if (testMode) {
  fake = startFakeUpstream({ port: 25566 });
  config.upstreamHost = "127.0.0.1";
  config.upstreamPort = 25566;
  config.upstreamAuth = "offline";
  config.localOnlineMode = false;
  console.log("[test-mode] Fake Hypixel on 127.0.0.1:25566, proxy on 127.0.0.1:25565");
  console.log("[test-mode] Connect Minecraft 1.8.9 to 127.0.0.1:25565 (offline account OK)");
}
const proxy = startProxy(config);

if (!process.argv.includes("--no-tui") && process.stdout.isTTY) {
  startTui(() => proxy.commands(), config, () => {
    proxy.close();
    fake?.close();
    process.exit(0);
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    proxy.close();
    fake?.close();
    process.exit(0);
  });
}
