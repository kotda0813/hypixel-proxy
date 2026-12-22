# User Scripts

Drop `.ts`, `.js`, or `.mjs` files into `./scripts/` (override with
`PROXY_SCRIPTS_DIR`). They load when a player connects and whenever you
run `/pscript reload` in game. `/pscript list` shows loaded scripts and
their commands.

A script default-exports a function that receives the API:

```ts
export default (api) => {
  // Custom local command: /hello [name] (never sent to the server)
  api.command("hello", (args) => [`§eHello, ${args[0] ?? "world"}!`]);

  // Observe incoming chat (plain text)
  api.onChat((text) => {
    if (text.includes("has joined")) api.sendMessage("§7someone joined");
  });

  // Observe clientbound packets by name, or "*" for all (read-only)
  api.onPacket("player_info", (data) => api.log(JSON.stringify(data)));

  // Local chat message to the player only
  api.sendMessage("§a[MyScript] ready");

  // Structured log line
  api.log("loaded");
};
```

Notes:

- Command handlers may be async and return an array of chat lines.
- Handler errors are isolated: a broken script cannot break relaying.
- Scripts run with full local trust, like any mod. Only install scripts
  you trust; never run a script someone sent you without reading it.
- Files starting with `_` are ignored (use them as shared helpers).
