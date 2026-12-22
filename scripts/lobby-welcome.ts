export const meta = { name: "Lobby Welcome", description: "Greets on lobby join messages" };
export default (api) => {
  api.onChat((text) => {
    if (/welcome to hypixel/i.test(text)) api.sendMessage("§6[Proxy] §f/proxy help for commands");
  });
};
