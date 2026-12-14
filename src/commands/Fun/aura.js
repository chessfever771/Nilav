import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

function getDailySeed(userId) {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const input = `${userId}:${todayUtc}:titanbot-aura`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function calculateDailyAura(userId) {
  const seed = getDailySeed(userId);
  const roll = seed % 100;

  if (roll === 0) {
    return 999999;
  }
  if (roll === 1) {
    return -99999;
  }

  // Spread across -50,000 to +100,000
  return (seed % 150001) - 50000;
}

function getAuraTier(score) {
  if (score >= 90000) {
    return {
      rank: 'Untouchable Main Character 👑',
      color: '#ffd700',
      note: 'Walks into the VC and the anime opening starts playing.',
      endpoints: [
        'https://nekos.best/api/v2/smug',
        'https://api.waifu.pics/sfw/smug',
      ],
    };
  }
  if (score >= 45000) {
    return {
      rank: 'Certified Aura Farmer ⚡',
      color: '#00e676',
      note: 'Effortless W energy all day. Even misclicks look intentional.',
      endpoints: [
        'https://nekos.best/api/v2/wink',
        'https://nekos.best/api/v2/thumbsup',
        'https://nekos.best/api/v2/dance',
      ],
    };
  }
  if (score >= 10000) {
    return {
      rank: 'Positive Presence ✨',
      color: '#29b6f6',
      note: 'Solid vibes, clean plays, zero embarrassing moments detected.',
      endpoints: [
        'https://nekos.best/api/v2/happy',
        'https://nekos.best/api/v2/nod',
      ],
    };
  }
  if (score >= 0) {
    return {
      rank: 'Neutral NPC Energy 😐',
      color: '#90a4ae',
      note: 'Purely existing. Neither farming nor losing aura today.',
      endpoints: [
        'https://nekos.best/api/v2/shrug',
        'https://nekos.best/api/v2/bored',
        'https://nekos.best/api/v2/think',
      ],
    };
  }
  if (score >= -25000) {
    return {
      rank: 'Minor Aura Loss 📉',
      color: '#ff9800',
      note: 'Caught typing a whole paragraph only to make a typo.',
      endpoints: [
        'https://nekos.best/api/v2/facepalm',
        'https://nekos.best/api/v2/pout',
      ],
    };
  }
  return {
    rank: 'Generational Aura Debt 💀',
    color: '#ff1744',
    note: 'Log off and lay low until tomorrow’s reset.',
    endpoints: [
      'https://nekos.best/api/v2/cry',
      'https://nekos.best/api/v2/facepalm',
      'https://api.waifu.pics/sfw/cringe',
    ],
  };
}

async function fetchAuraGif(endpoints) {
  const pool = [...endpoints].sort(() => Math.random() - 0.5);

  for (const url of pool) {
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
      // Try next endpoint if request times out or fails.
    }
  }

  return { gifUrl: null, animeName: null };
}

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

async function resolveOptionalTarget(context, fallbackUser) {
  const guild = context.guild || context._message?.guild || context.message?.guild;

  if (context.options) {
    const member = context.options.getMember?.('target');
    if (member) return member;

    const user = context.options.getUser?.('target');
    if (user) {
      return guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
    }
    return fallbackUser;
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
    return fallbackUser;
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
    .setName('aura')
    .setDescription('Check your or another member’s daily aura balance with an anime GIF!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to scan (defaults to you)').setRequired(false),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const resolved = await resolveOptionalTarget(context, author);

    if (!resolved || 'notFoundQuery' in resolved) {
      return replyContext(context, isSlash, {
        content: `❌ Could not find any member matching **"${resolved?.notFoundQuery}"** in this server.`,
      });
    }

    const targetUser = resolved.user || resolved;
    const displayName = resolved.displayName || targetUser.globalName || targetUser.username;
    const score = calculateDailyAura(targetUser.id);
    const tier = getAuraTier(score);
    const formattedScore = `${score >= 0 ? '+' : '-'}${Math.abs(score).toLocaleString('en-US')} Aura`;

    const { gifUrl, animeName } = await fetchAuraGif(tier.endpoints);
    const footerText = animeName
      ? `Resets daily at 00:00 UTC • Anime: ${animeName}`
      : 'Resets daily at 00:00 UTC';

    const embed = new EmbedBuilder()
      .setColor(tier.color)
      .setAuthor({
        name: `${displayName}'s Daily Aura`,
        iconURL: targetUser.displayAvatarURL({ size: 128 }),
      })
      .setThumbnail(targetUser.displayAvatarURL({ size: 128 }))
      .addFields(
        { name: 'Balance', value: `**${formattedScore}**`, inline: true },
        { name: 'Status', value: tier.rank, inline: true },
        { name: 'Verdict', value: tier.note, inline: false },
      )
      .setFooter({ text: footerText });

    if (gifUrl) {
      embed.setImage(gifUrl);
    }

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
