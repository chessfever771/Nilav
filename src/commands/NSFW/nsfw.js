import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const VALID_CATEGORIES = ['waifu', 'neko'];

function extractCategory(context) {
  const slashChoice = context.options?.getString?.('category');
  if (slashChoice && VALID_CATEGORIES.includes(slashChoice.toLowerCase())) {
    return slashChoice.toLowerCase();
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

  if (VALID_CATEGORIES.includes(raw)) {
    return raw;
  }

  return VALID_CATEGORIES[Math.floor(Math.random() * VALID_CATEGORIES.length)];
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
    .setName('nsfw')
    .setDescription('Fetch an anime image in any channel')
    .setDMPermission(false)
    .setNSFW(false)
    .addStringOption((opt) =>
      opt
        .setName('category')
        .setDescription('Choose an image category (defaults to random)')
        .setRequired(false)
        .addChoices(
          { name: 'Waifu', value: 'waifu' },
          { name: 'Neko', value: 'neko' },
        ),
    ),
  category: 'NSFW',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());

    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const category = extractCategory(context);

    try {
      const res = await fetch(`https://api.waifu.pics/nsfw/${category}`, {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      if (!data?.url) {
        throw new Error('No image URL returned');
      }

      const embed = new EmbedBuilder()
        .setColor('#d81b60')
        .setTitle(`🔞 NSFW • ${category.charAt(0).toUpperCase() + category.slice(1)}`)
        .setImage(data.url);

      await replyContext(context, isSlash, { embeds: [embed] });
    } catch {
      await replyContext(context, isSlash, {
        content: '⚠️ Could not fetch an image right now. Try again in a moment!',
      });
    }
  },
};
