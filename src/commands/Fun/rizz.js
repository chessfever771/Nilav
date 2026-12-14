import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const RIZZ_LINES = [
  (u, t) => `<@${u.id}> looks at <@${t.id}>: *"Are you a Wi-Fi signal? Because I’m feeling a strong connection."* 📶✨`,
  (u, t) => `<@${u.id}> leans in to <@${t.id}>: *"Do you have a map? I just got completely lost in your eyes."* 🗺️💖`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Are you made of copper and tellurium? Because you’re Cu-Te."* 🧪💫`,
  (u, t) => `<@${u.id}> smirks at <@${t.id}>: *"I was going to say something really sweet, but you’re already sweeter than anything I had planned."* 🍯🔥`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"If being fine were a crime, you’d be serving a life sentence with no parole."* 🚨💘`,
  (u, t) => `<@${u.id}> whispers to <@${t.id}>: *"Is your name Google? Because you’ve got everything I’ve been searching for."* 🔍✨`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Forget butterflies—you just gave me the entire zoo."* 🦋💓`,
  (u, t) => `<@${u.id}> looks at <@${t.id}>: *"I’m not a photographer, but I can definitely picture us together."* 📸💞`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Are you a keyboard? Because you’re just my type."* ⌨️😉`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"My ping dropped to 1ms the second you joined the chat."* ⚡❤️`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Do you believe in love at first sight, or should I type in chat again?"* 💬🌹`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Even a 100-pull gacha banner couldn't drop someone as rare as you."* 🌟💎`,
];

const RIZZ_ENDPOINTS = [
  'https://nekos.best/api/v2/wink',
  'https://nekos.best/api/v2/blush',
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

async function fetchRizzGif() {
  const shuffled = [...RIZZ_ENDPOINTS].sort(() => Math.random() - 0.5);
  for (const url of shuffled) {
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
    } catch {
      // Try next endpoint if request times out.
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
    .setName('rizz')
    .setDescription('Shoot your shot with a smooth (or dangerously cheesy) rizz line!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to rizz up').setRequired(true),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const resolved = await resolveTarget(context);

    if (!resolved || 'notFoundQuery' in resolved) {
      const missing = resolved?.notFoundQuery;
      const msg = missing
        ? `❌ Could not find any member matching **"${missing}"** in this server.`
        : '⚠️ Mention a member, type their username, or reply to their message with `mmrizz`.';
      return replyContext(context, isSlash, { content: msg });
    }

    const targetUser = resolved.user || resolved;
    if (targetUser.id === author.id) {
      return replyContext(context, isSlash, {
        content: `<@${author.id}> is practicing rizz lines in front of the mirror again. 🪞✨`,
      });
    }

    const { gifUrl, animeName } = await fetchRizzGif();
    const line = RIZZ_LINES[Math.floor(Math.random() * RIZZ_LINES.length)](author, targetUser);

    const embed = new EmbedBuilder()
      .setColor('#ff4081')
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
