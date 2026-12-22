export const meta = { name: "Dice", description: "/dice [sides]" };
export default (api) => {
  api.command("dice", (args) => {
    const sides = Math.max(2, Number(args[0]) || 6);
    return [`§6[Dice] §f${1 + Math.floor(Math.random() * sides)} / ${sides}`];
  });
};
