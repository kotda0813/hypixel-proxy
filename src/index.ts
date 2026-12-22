import { loadConfig } from "./config.ts";
import { startProxy } from "./proxy.ts";

const proxy = startProxy(loadConfig());

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    proxy.close();
    process.exit(0);
  });
}
