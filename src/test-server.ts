import { startFakeUpstream } from "./fake-upstream.ts";

const port = Number(process.env.FAKE_UPSTREAM_PORT ?? 25566);
const server = startFakeUpstream({ port });

console.log(`Fake Hypixel test server listening on 127.0.0.1:${port}`);
console.log("Run the proxy against it with:");
console.log(
  `  UPSTREAM_HOST=127.0.0.1 UPSTREAM_PORT=${port} UPSTREAM_AUTH=offline PROXY_LOCAL_ONLINE_MODE=false bun run start`,
);
console.log("Then connect Minecraft 1.8.9 to 127.0.0.1:25565 (offline account).");

const shutdown = () => {
  server.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
