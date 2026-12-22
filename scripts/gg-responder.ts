export const meta = { name: "GG Responder", description: "Replies gg in local chat" };
export default (api) => {
  api.onChat((text) => { if (/\bgg\b/i.test(text)) api.sendMessage("§agg!"); });
};
