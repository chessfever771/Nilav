import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const SLAP_PHRASES = [
  (u, t) => `<@${u.id}> *winds up and delivers a thunderous anime slap to* <@${t.id}>! 👋💥`,
  (u, t) => `<@${u.id}> *slaps some sense straight back into* <@${t.id}>! 💢⚡`,
  (u, t) => `*CRITICAL HIT!* <@${u.id}> *smacks* <@${t.id}> *into next week!* 👋🔥`,
  (u, t) => `<@${u.id}> *didn't hesitate—one crisp slap and* <@${t.id}> *is seeing stars!* 💫👋`,
  (u, t) => `<@${u.id}> *gives* <@${t.id}> *a reality check at Mach 3!* 💥😤`,
];

const SLAP_ENDPOINTS = [
  'https://nekos.best/api/v2/slap',
  'https://api.waifu.pics/sfw/slap',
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

async function fetchSlapGif() {
  for (const url of SLAP_ENDPOINTS) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;

      const data = await res.json();
      if (data?.results?.[0]?.url) {
        return {
          gifUrl: data.results[0].url,
          animeName: data.results[0].anime_name || null,
        };
      }
      if (data?.url) {
        return {
          gifUrl: data.url,
          animeName: null,
        };
      }
    } catch {
      // Try backup endpoint on timeout/error.
    }
  }
  return { gifUrl: null, animeName: null };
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
    .setName('slap')
    .setDescription('Slap another member with an anime reaction GIF!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to slap').setRequired(true),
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
        : '⚠️ Mention a member, type their username, or reply to their message with `mmslap`.';
      return replyContext(context, isSlash, { content: msg });
    }

    const targetUser = resolved.user || resolved;

    if (targetUser.id === author.id) {
      return replyContext(context, isSlash, {
        content: `<@${author.id}> *slaps their own forehead in disappointment.* 🤦‍♂️`,
      });
    }

    if (clientUser && targetUser.id === clientUser.id) {
      return replyContext(context, isSlash, {
        content: `*sidesteps effortlessly* — Too slow, <@${author.id}>! ⚡😎`,
      });
    }

    const { gifUrl, animeName } = await fetchSlapGif();
    const line = SLAP_PHRASES[Math.floor(Math.random() * SLAP_PHRASES.length)](author, targetUser);

    const embed = new EmbedBuilder()
      .setColor('#ff7043')
      .setDescription(line);

    if (gifUrl) {
      embed.setImage(gifUrl);
    }
    if (animeName) {
      embed.setFooter({ text: `Anime: ${animeName}` });
    }

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
