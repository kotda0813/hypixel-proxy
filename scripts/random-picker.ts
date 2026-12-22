export const meta = { name: "Random Picker", description: "/pick a b c" };
export default (api) => {
  api.command("pick", (args) => {
    if (!args.length) return ["§7usage: /pick a b c"];
    return [`§6[Pick] §f${args[Math.floor(Math.random() * args.length)]}`];
  });
};
