export const meta = { name: "Calculator", description: "/calc 1+2*3" };
export default (api) => {
  api.command("calc", (args) => {
    const expr = args.join("");
    if (!/^[0-9+\-*/(). ]+$/.test(expr)) return ["§7numbers and + - * / ( ) only"];
    try { return [`§6[Calc] §f${expr} = ${Function("return (" + expr + ")")()}`]; }
    catch { return ["§cinvalid expression"]; }
  });
};
