import type { Context } from 'grammy';

/** Является ли автор апдейта администратором/создателем чата. */
export async function isChatAdmin(ctx: Context): Promise<boolean> {
  const userId = ctx.from?.id;
  if (!userId) return false;
  const member = await ctx.getChatMember(userId);
  return member.status === 'administrator' || member.status === 'creator';
}
