export const meta = { name: "Chat Filter", description: "Highlights mentions of keywords" };
export default (api) => {
  const words = ["cheater", "hacker", "sniper"];
  api.onChat((text) => {
    const hit = words.find((w) => text.toLowerCase().includes(w));
    if (hit) api.sendMessage(`§c[Filter] §fkeyword: ${hit}`);
  });
};
