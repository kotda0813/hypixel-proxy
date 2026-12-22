export const meta = { name: "Stopwatch", description: "/sw start|stop" };
export default (api) => {
  let start = 0;
  api.command("sw", (args) => {
    if (args[0] === "start") { start = Date.now(); return ["§6[SW] §fstarted"]; }
    if (!start) return ["§7not running"];
    return [`§6[SW] §f${((Date.now() - start) / 1000).toFixed(2)}s`];
  });
};
