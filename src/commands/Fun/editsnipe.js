import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getEditedSnipe } from '../../utils/snipeStore.js';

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
    .setName('editsnipe')
    .setDescription('Reveal the original text of a recently edited message!')
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('index')
        .setDescription('Which edited message to show (1 = latest, up to 10)')
        .setMinValue(1)
        .setMaxValue(10)
        .setRequired(false),
    ),
  aliases: ['esnipe'],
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
    const result = getEditedSnipe(channel.id, index);

    if (!result) {
      return replyContext(context, isSlash, {
        content: '🕵️ No recently edited messages found in this channel.',
      });
    }

    const { entry, position, total } = result;
    const unixSeconds = Math.floor(entry.timestamp / 1000);

    const embed = new EmbedBuilder()
      .setColor('#ffa726')
      .setAuthor({
        name: `${entry.authorName} (@${entry.authorTag})`,
        iconURL: entry.authorAvatar,
      })
      .addFields(
        { name: 'Before', value: entry.before.slice(0, 1000), inline: false },
        { name: 'After', value: entry.after.slice(0, 1000), inline: false },
      )
      .setDescription(
        entry.messageUrl
          ? `🕒 Edited <t:${unixSeconds}:R> • [Jump to message](${entry.messageUrl})`
          : `🕒 Edited <t:${unixSeconds}:R>`,
      )
      .setFooter({ text: `Edited message ${position} of ${total} • #${channel.name}` });

    return replyContext(context, isSlash, { embeds: [embed] });
  },
};
