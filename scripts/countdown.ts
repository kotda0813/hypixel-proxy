export const meta = { name: "Countdown", description: "/countdown <seconds>" };
export default (api) => {
  api.command("countdown", (args) => {
    const sec = Math.min(300, Math.max(1, Number(args[0]) || 10));
    setTimeout(() => api.sendMessage(`§6[Countdown] §f${sec}s done!`), sec * 1000);
    return [`§6[Countdown] §f${sec}s started`];
  });
};
