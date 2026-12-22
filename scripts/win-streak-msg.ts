export const meta = { name: "Win Message", description: "Celebrates wins locally" };
export default (api) => {
  api.onChat((text) => {
    if (/you won|victory/i.test(text)) api.sendMessage("§a§lVICTORY! §fcheck /pwin");
  });
};
