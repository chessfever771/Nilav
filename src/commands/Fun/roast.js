import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const ROAST_LINES = [
  (t) => `<@${t.id}>, you're the reason shampoo bottles have instructions.`,
  (t) => `<@${t.id}> brings everyone so much joy… whenever they leave the voice channel.`,
  (t) => `<@${t.id}>, I’d agree with you, but then we’d both be wrong.`,
  (t) => `<@${t.id}> has two brain cells and both of them are fighting for third place.`,
  (t) => `<@${t.id}>, your Wi-Fi signal has more stability than your decision-making.`,
  (t) => `<@${t.id}>, if your gameplay had a tutorial, even the NPCs would skip it.`,
  (t) => `<@${t.id}>, you’re not stupid—you just have terrible luck whenever you try thinking.`,
  (t) => `<@${t.id}>, somewhere out there a tree is working overtime to replace the oxygen you waste.`,
  (t) => `<@${t.id}>, you look like you press "Alt + F4" when someone tells you it boosts FPS.`,
  (t) => `<@${t.id}>, your secrets are safe with me—I wasn’t even listening when you told them.`,
  (t) => `<@${t.id}>, you’re like a software update at 2 AM: nobody asked for you and you still slow everything down.`,
  (t) => `<@${t.id}>, I’d explain it to you, but I left my crayons at home.`,
  (t) => `<@${t.id}>, you’re the human equivalent of a "loading..." spinner stuck at 99%.`,
  (t) => `<@${t.id}>, even auto-correct gave up trying to fix your takes.`,
  (t) => `<@${t.id}>, you have the confidence of someone who hasn't checked the scoreboard yet.`,
  (t) => `<@${t.id}>, if common sense were currency, you’d be filing for bankruptcy.`,
];

const SELF_ROAST_LINES = [
  (u) => `<@${u.id}> tried to roast themselves—honestly, I couldn't have done a better job.`,
  (u) => `<@${u.id}> is doing friendly fire in chat because nobody else wanted the smoke.`,
];

function extractTargetQuery(context) {
  if (Array.isArray(context.args) && context.args.length > 0) {
    return context.args.join(' ').trim();
  }
  if (typeof context.args === 'string' && context.args.trim()) {
    return context.args.trim();
  }
  const rawMsg = context._message || context.message || context;
  const content = (rawMsg?.content || '').trim();
  const parts = content.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ').trim() : '';
}

async function resolveTarget(context) {
  const guild = context.guild || context._message?.guild || context.message?.guild;

  if (context.options) {
    const member = context.options.getMember?.('target');
    if (member) return member;

    const user = context.options.getUser?.('target');
    if (user) {
      return guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
    }
  }

  const rawMsg = context._message || context.message || context;
  const mentions = rawMsg?.mentions;
  if (mentions?.members?.size > 0) return mentions.members.first();
  if (mentions?.users?.size > 0) {
    const user = mentions.users.first();
    return guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
  }

  const targetQuery = extractTargetQuery(context);
  if (!targetQuery) {
    if (rawMsg?.reference?.messageId && rawMsg?.channel?.messages) {
      const repliedMsg = await rawMsg.channel.messages.fetch(rawMsg.reference.messageId).catch(() => null);
      if (repliedMsg?.member) return repliedMsg.member;
      if (repliedMsg?.author) return repliedMsg.author;
    }
    return { notFoundQuery: '' };
  }

  if (!guild) return { notFoundQuery: targetQuery };

  const cleanId = targetQuery.replace(/[<@!>]/g, '');
  if (/^\d{17,20}$/.test(cleanId)) {
    const byId = await guild.members.fetch(cleanId).catch(() => null);
    if (byId) return byId;
    const client = context.client || rawMsg?.client;
    if (client) {
      const userById = await client.users.fetch(cleanId).catch(() => null);
      if (userById) return userById;
    }
  }

  const search = targetQuery.toLowerCase();
  const cached = guild.members.cache.find((m) =>
    m.user?.username?.toLowerCase() === search ||
    m.user?.globalName?.toLowerCase() === search ||
    m.displayName?.toLowerCase() === search ||
    (m.nickname && m.nickname.toLowerCase() === search),
  );
  if (cached) return cached;

  try {
    const searchResults = await guild.members.search({ query: targetQuery, limit: 10 });
    if (searchResults?.size > 0) {
      const exact = searchResults.find((m) =>
        m.user?.username?.toLowerCase() === search ||
        m.user?.globalName?.toLowerCase() === search ||
        m.displayName?.toLowerCase() === search ||
        (m.nickname && m.nickname.toLowerCase() === search),
      );
      return exact || searchResults.first();
    }
  } catch {}

  return { notFoundQuery: targetQuery };
}

async function replyContext(context, isSlash, payload) {
  if (isSlash) {
    if (context.deferred || context.replied) {
      return context.editReply(payload);
    }
    return context.reply(payload);
  }
  if (typeof context.reply === 'function') {
    return context.reply(payload);
  }
  const channel = context.channel || context._message?.channel || context.message?.channel;
  return channel?.send(payload);
}

export default {
  data: new SlashCommandBuilder()
    .setName('roast')
    .setDescription('Drop a savage roast on another member!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to roast').setRequired(true),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const clientUser = context.client?.user || context._message?.client?.user;
    const resolved = await resolveTarget(context);

    if (!resolved || 'notFoundQuery' in resolved) {
      const missing = resolved?.notFoundQuery;
      const msg = missing
        ? `❌ Could not find any member matching **"${missing}"** in this server.`
        : '⚠️ Mention a member, type their username, or reply to their message with `mmroast`.';
      return replyContext(context, isSlash, { content: msg });
    }

    const targetUser = resolved.user || resolved;

    if (targetUser.id === author.id) {
      const selfLine = SELF_ROAST_LINES[Math.floor(Math.random() * SELF_ROAST_LINES.length)](author);
      const embed = new EmbedBuilder()
        .setColor('#ff7043')
        .setTitle('🔥 Self-Roast')
        .setDescription(selfLine);
      return replyContext(context, isSlash, { embeds: [embed] });
    }

    if (clientUser && targetUser.id === clientUser.id) {
      const rebound = ROAST_LINES[Math.floor(Math.random() * ROAST_LINES.length)](author);
      const embed = new EmbedBuilder()
        .setColor('#d50000')
        .setTitle('🔄 UNO REVERSE!')
        .setDescription(`Nice try <@${author.id}>, I’m running on cloud servers—you’re running on 3 hours of sleep.\n\n${rebound}`);
      return replyContext(context, isSlash, { embeds: [embed] });
    }

    const line = ROAST_LINES[Math.floor(Math.random() * ROAST_LINES.length)](targetUser);
    const embed = new EmbedBuilder()
      .setColor('#ff5722')
      .setDescription(`🔥 ${line}`)
      .setFooter({ text: `Roasted by ${author.username}` });

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
