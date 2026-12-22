export const meta = { name: "Coords", description: "Shows last position packet, /coords" };
export default (api) => {
  let pos = null;
  api.onPacket("position", (data) => { pos = data; });
  api.command("coords", () => [pos ? `§6[Coords] §f${pos.x?.toFixed(1)} ${pos.y?.toFixed(1)} ${pos.z?.toFixed(1)}` : "§7no position yet"]);
};
