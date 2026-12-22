export const meta = { name: "Pearl Timer", description: "16s ender pearl cooldown, /pearl" };
export default (api) => {
  api.command("pearl", () => {
    setTimeout(() => api.sendMessage("§d[Pearl] §fready!"), 16000);
    return ["§d[Pearl] §ftimer started (16s)"];
  });
};
