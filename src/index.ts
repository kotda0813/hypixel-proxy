import { loadConfig } from "./config.ts";
import { startProxy } from "./proxy.ts";
import { startTui } from "./tui.ts";

const config = loadConfig();
const proxy = startProxy(config);

if (!process.argv.includes("--no-tui") && process.stdout.isTTY) {
  startTui(() => proxy.commands(), config, () => {
    proxy.close();
    process.exit(0);
  });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    proxy.close();
    process.exit(0);
  });
}
