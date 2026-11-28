import { query, mutation } from "./_generated/server";

export const get = query({
  args: {},
  handler: async (ctx) => (await ctx.db.query("smoke").first())?.count ?? 0,
});

export const bump = mutation({
  args: {},
  handler: async (ctx) => {
    const doc = await ctx.db.query("smoke").first();
    if (doc) await ctx.db.patch(doc._id, { count: doc.count + 1 });
    else await ctx.db.insert("smoke", { count: 1 });
  },
});