import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

const phrases = [
  (u, t) => `*wraps arms tightly around* <@${t.id}> *giving a warm hug!* 🤗✨`,
  (u, t) => `*gives* <@${t.id}> *a huge, comforting bear hug!* 💖`,
  (u, t) => `Sending a giant dose of warm hugs to <@${t.id}>! ✨`,
  (u, t) => `*pulls* <@${t.id}> *into a soft, cozy embrace* (つ≧▽≦)つ`,
];

function extractRawQuery(context, args) {
  if (Array.isArray(args) && args.length > 0) return args.join(' ').trim();
  if (Array.isArray(context.args) && context.args.length > 0) return context.args.join(' ').trim();
  if (typeof context.args === 'string' && context.args.trim()) return context.args.trim();

  const rawMsg = context._message || context.message || context;
  const content = (rawMsg?.content || '').trim();
  if (!content) return '';

  const parts = content.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ').trim() : '';
}

async function resolveTarget(context, args) {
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

  const query = extractRawQuery(context, args);
  if (!query || !guild) return { notFoundQuery: query };

  const cleanId = query.replace(/[<@!>]/g, '');
  if (/^\d{17,20}$/.test(cleanId)) {
    const byId = await guild.members.fetch(cleanId).catch(() => null);
    if (byId) return byId;
  }

  const search = query.toLowerCase();
  const cached = guild.members.cache.find((m) =>
    m.user?.username?.toLowerCase() === search ||
    m.user?.globalName?.toLowerCase() === search ||
    m.displayName?.toLowerCase() === search ||
    (m.nickname && m.nickname.toLowerCase() === search),
  );
  if (cached) return cached;

  try {
    const fetched = await guild.members.fetch({ query, limit: 1 });
    if (fetched?.size > 0) return fetched.first();
  } catch {}

  return { notFoundQuery: query };
}

export default {
  data: new SlashCommandBuilder()
    .setName('hug')
    .setDescription('Give someone a warm, tight hug!')
    .setDMPermission(false)
    .addUserOption((opt) => opt.setName('target').setDescription('Member to hug').setRequired(true)),
  category: 'Fun',

  async execute(context, args) {
    await InteractionHelper.safeDefer(context);

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const resolved = await resolveTarget(context, args);

    if (!resolved || 'notFoundQuery' in resolved) {
      const missingQuery = resolved?.notFoundQuery;
      const msg = missingQuery
        ? `❌ Could not find any member matching **"${missingQuery}"** in this server.`
        : '⚠️ Please mention a member or provide their username.';
      return InteractionHelper.safeEditReply(context, { content: msg });
    }

    const targetUser = resolved.user || resolved;
    if (targetUser.id === author.id) {
      return InteractionHelper.safeEditReply(context, {
        content: '*hugs yourself tightly* (つ´∀｀)つ You deserve all the love!',
      });
    }

    try {
      const res = await fetch('https://nekos.best/api/v2/hug', {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const gifUrl = data?.results?.[0]?.url;

      const line = phrases[Math.floor(Math.random() * phrases.length)](author, targetUser);
      const embed = new EmbedBuilder().setColor('#ff4081').setDescription(line);
      if (gifUrl) embed.setImage(gifUrl);

      await InteractionHelper.safeEditReply(context, { embeds: [embed] });
    } catch {
      await InteractionHelper.safeEditReply(context, {
        content: `*wraps arms around* <@${targetUser.id}> *giving a warm hug!* 🤗`,
      });
    }
  },
};
