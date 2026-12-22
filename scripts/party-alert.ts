export const meta = { name: "Party Alert", description: "Alerts on party invites" };
export default (api) => {
  api.onChat((text) => {
    if (/party invite|invited you to/i.test(text)) api.sendMessage("§6[Alert] §fparty invite!");
  });
};
