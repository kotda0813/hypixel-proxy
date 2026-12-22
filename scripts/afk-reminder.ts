export const meta = { name: "AFK Reminder", description: "Reminder every 10 minutes" };
export default (api) => {
  setInterval(() => api.sendMessage("§7[Reminder] §fhydration check"), 10 * 60 * 1000).unref?.();
};
