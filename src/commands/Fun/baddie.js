import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const BADDIE_TITLES = [
  'Certified Baddie ✨',
  'Main Character Energy 💅',
  'Unmatched Aura 👑',
  'Slay Mode Activated 🔥',
  'Iconic Energy 💖',
];

const ART_ENDPOINTS = [
  'https://nekos.best/api/v2/waifu',
  'https://api.waifu.pics/sfw/waifu',
];

const GIF_ENDPOINTS = [
  'https://nekos.best/api/v2/smug',
  'https://nekos.best/api/v2/wink',
];

function extractStylePreference(context) {
  const slashStyle = context.options?.getString?.('style');
  if (slashStyle) {
    return slashStyle.toLowerCase();
  }

  let raw = '';
  if (Array.isArray(context.args) && context.args.length > 0) {
    raw = context.args.join(' ').trim().toLowerCase();
  } else if (typeof context.args === 'string' && context.args.trim()) {
    raw = context.args.trim().toLowerCase();
  } else {
    const rawMsg = context._message || context.message || context;
    const content = (rawMsg?.content || '').trim();
    const parts = content.split(/\s+/);
    raw = parts.length > 1 ? parts.slice(1).join(' ').trim().toLowerCase() : '';
  }

  if (raw === 'art' || raw === 'pic' || raw === 'image') return 'art';
  if (raw === 'gif' || raw === 'animated') return 'gif';
  return null;
}

async function fetchBaddieMedia(style) {
  let pool;
  if (style === 'art') {
    pool = [...ART_ENDPOINTS];
  } else if (style === 'gif') {
    pool = [...GIF_ENDPOINTS];
  } else {
    const all = [...ART_ENDPOINTS, ...GIF_ENDPOINTS];
    pool = all.sort(() => Math.random() - 0.5);
  }

  for (const url of pool) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;

      const data = await res.json();
      if (data?.results?.[0]?.url) {
        const item = data.results[0];
        return {
          imageUrl: item.url,
          credit: item.anime_name
            ? `Anime: ${item.anime_name}`
            : item.artist_name
              ? `Artist: ${item.artist_name}`
              : null,
        };
      }
      if (data?.url) {
        return {
          imageUrl: data.url,
          credit: null,
        };
      }
    } catch {
      // Try the next endpoint if a request times out or fails.
    }
  }

  throw new Error('All baddie endpoints failed');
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
    .setName('baddie')
    .setDescription('Drop an anime baddie pic or GIF with main-character energy!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('style')
        .setDescription('Choose artwork or animated GIF (defaults to random)')
        .setRequired(false)
        .addChoices(
          { name: 'Anime Art', value: 'art' },
          { name: 'Animated GIF', value: 'gif' },
        ),
    ),
  aliases: ['baddies'],
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const style = extractStylePreference(context);

    try {
      const { imageUrl, credit } = await fetchBaddieMedia(style);
      const title = BADDIE_TITLES[Math.floor(Math.random() * BADDIE_TITLES.length)];

      const embed = new EmbedBuilder()
        .setColor('#e91e63')
        .setTitle(title)
        .setImage(imageUrl);

      if (credit) {
        embed.setFooter({ text: credit });
      }

      await replyContext(context, isSlash, { embeds: [embed] });
    } catch {
      await replyContext(context, isSlash, {
        content: '⚠️ Could not fetch an image right now. Try again in a moment!',
      });
    }
  },
};
