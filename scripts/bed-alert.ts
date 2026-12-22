export const meta = { name: "Bed Alert", description: "Alerts on bed destruction" };
export default (api) => {
  api.onChat((text) => {
    if (/bed (was )?destroyed|bed destruction/i.test(text)) api.sendMessage("§c[Bed] §fbed destroyed!");
  });
};
