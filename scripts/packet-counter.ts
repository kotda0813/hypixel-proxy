export const meta = { name: "Packet Counter", description: "Counts packets, /packets" };
export default (api) => {
  let count = 0;
  api.onPacket("*", () => { count++; });
  api.command("packets", () => [`§6[Packets] §f${count} received`]);
};
