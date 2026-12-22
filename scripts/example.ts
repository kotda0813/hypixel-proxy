export const meta = { name: "Example", description: "Example module" };
// Example user script. Copy this file, edit freely, then run /pscript reload.
// Scripts are loaded from ./scripts (or $PROXY_SCRIPTS_DIR) on connect.
export default (api: {
  command(name: string, handler: (args: string[]) => string[]): void;
  onChat(handler: (plainText: string) => void): void;
  onPacket(name: string, handler: (data: unknown) => void): void;
  sendMessage(text: string): void;
  log(message: string): void;
}) => {
  // /hello [name] — a custom local command (never sent to the server)
  api.command("hello", (args) => [`§e[Hello] §fHello, ${args[0] ?? "world"}!`]);

  // React to incoming chat
  api.onChat((text) => {
    if (/\bgg\b/i.test(text)) {
      api.sendMessage("§a[Script] gg detected!");
    }
  });

  api.log("example script loaded");
};
