import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getDeletedSnipe } from '../../utils/snipeStore.js';

function extractIndex(context) {
  const slashIndex = context.options?.getInteger?.('index');
  if (typeof slashIndex === 'number' && slashIndex >= 1) {
    return slashIndex;
  }

  let raw = '';
  if (Array.isArray(context.args) && context.args.length > 0) {
    raw = context.args[0];
  } else if (typeof context.args === 'string' && context.args.trim()) {
    raw = context.args.trim().split(/\s+/)[0];
  } else {
    const rawMsg = context._message || context.message || context;
    const parts = (rawMsg?.content || '').trim().split(/\s+/);
    raw = parts[1] || '';
  }

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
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
    .setName('snipe')
    .setDescription('Reveal the most recently deleted message in this channel!')
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('index')
        .setDescription('Which deleted message to show (1 = latest, up to 10)')
        .setMinValue(1)
        .setMaxValue(10)
        .setRequired(false),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    const channel = context.channel || context._message?.channel || context.message?.channel;

    if (!channel) {
      return replyContext(context, isSlash, {
        content: '❌ Could not resolve this channel.',
      });
    }

    const index = extractIndex(context);
    const result = getDeletedSnipe(channel.id, index);

    if (!result) {
      return replyContext(context, isSlash, {
        content: '🕵️ Nothing to snipe in this channel right now.',
      });
    }

    const { entry, position, total } = result;
    const unixSeconds = Math.floor(entry.timestamp / 1000);

    const descriptionParts = [];
    if (entry.content) {
      descriptionParts.push(entry.content.slice(0, 3800));
    } else {
      descriptionParts.push('*(No text content — attachment only)*');
    }

    if (entry.attachmentLinks.length > 0) {
      descriptionParts.push(`\n**Attachments:** ${entry.attachmentLinks.join(', ')}`);
    }

    descriptionParts.push(`\n🕒 Deleted <t:${unixSeconds}:R>`);

    const embed = new EmbedBuilder()
      .setColor('#5865f2')
      .setAuthor({
        name: `${entry.authorName} (@${entry.authorTag})`,
        iconURL: entry.authorAvatar,
      })
      .setDescription(descriptionParts.join('\n'))
      .setFooter({ text: `Deleted message ${position} of ${total} • #${channel.name}` });

    if (entry.imageUrl) {
      embed.setImage(entry.imageUrl);
    }

    return replyContext(context, isSlash, { embeds: [embed] });
  },
};
