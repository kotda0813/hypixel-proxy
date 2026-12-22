export const meta = { name: "Kill Counter", description: "Counts kill messages, /kills" };
export default (api) => {
  let kills = 0;
  api.onChat((text) => { if (/was killed by|final kill/i.test(text)) kills++; });
  api.command("kills", () => [`§6[Kills] §f${kills} this session`]);
};
