# Modules

Modules let you extend hypixel-proxy freely. A module is a single
`.ts`, `.js`, or `.mjs` file in the `scripts/` directory next to the
executable (override with `PROXY_SCRIPTS_DIR`).

## Quick start

Create `scripts/hello.ts`:

```ts
export const meta = { name: "Hello", description: "Says hello" };

export default (api) => {
  api.command("hello", (args) => [`§eHello ${args[0] ?? "world"}!`]);
  api.onChat((text) => {
    if (text.includes("gg")) api.sendMessage("§agg!");
  });
};
```

Restart the proxy, or run `/pscript reload` in game. Then `/hello`.

## GUI management

The terminal GUI has a **modules** tab (key `3`, or Tab/arrow keys):

- Lists every module with its name, description, commands, and errors
- `↑`/`↓` select, `Space`/`Enter` toggles ON/OFF
- Toggle state is saved to `data/modules.json` and applied immediately
  (the module set is reloaded; disabled modules are not executed)

In game: `/pscript list` shows loaded modules, `/pscript reload` reloads.

## API

| Method | Description |
|---|---|
| `api.command(name, handler)` | Register a local command `/name`. Handler receives `args: string[]`, returns chat lines (or a Promise). The command is not sent to the server. |
| `api.onChat(handler)` | Observe incoming chat as plain text. |
| `api.onPacket(name, handler)` | Observe clientbound packets by name (`"*"` for all). Read-only. |
| `api.sendMessage(text)` | Send a local chat message to the player only. Supports `§` color codes. |
| `api.log(message)` | Structured log line (visible in the TUI logs tab). |

Optional metadata export shown in the GUI:

```ts
export const meta = { name: "My Module", description: "What it does" };
```

Files starting with `_` are ignored (use them as shared helpers).

## Examples

Pearl timer reminder:

```ts
export const meta = { name: "Pearl Timer", description: "16s pearl cooldown" };
export default (api) => {
  api.command("pearl", () => {
    setTimeout(() => api.sendMessage("§d[Pearl] §fready!"), 16000);
    return ["§d[Pearl] §ftimer started"];
  });
};
```

Chat keyword alert:

```ts
export default (api) => {
  api.onChat((text) => {
    if (/party invite/i.test(text)) api.sendMessage("§6[Alert] §fparty invite!");
  });
};
```

## Safety

Modules run with full local trust, like any mod. Only install modules
you trust, and read modules received from other people before running
them. Handler errors are isolated and never break packet relaying.
