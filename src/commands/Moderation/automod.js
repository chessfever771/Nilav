import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { addBannedWord, removeBannedWord, getBannedWords } from '../../utils/automodStore.js';

function extractActionAndWord(context) {
  if (context.options) {
    const sub = context.options.getSubcommand?.() || 'list';
    const word = context.options.getString?.('word')?.trim() || '';
    return { action: sub, word };
  }

  let tokens = [];
  if (Array.isArray(context.args) && context.args.length > 0) {
    tokens = context.args;
  } else if (typeof context.args === 'string' && context.args.trim()) {
    tokens = context.args.trim().split(/\s+/);
  } else {
    const rawMsg = context._message || context.message || context;
    const parts = (rawMsg?.content || '').trim().split(/\s+/);
    tokens = parts.slice(1);
  }

  const action = (tokens[0] || 'list').toLowerCase();
  const word = tokens.slice(1).join(' ').trim();
  return { action, word };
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
    .setName('automod')
    .setDescription('Manage censored words and 1-minute AutoMod timeouts')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a word or phrase to the censorship list')
        .addStringOption((opt) =>
          opt.setName('word').setDescription('Word to censor').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a word from the censorship list')
        .addStringOption((opt) =>
          opt.setName('word').setDescription('Word to unban').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('View all currently censored words'),
    ),
  category: 'Moderation',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    const member = context.member || context._message?.member || context.message?.member;

    if (
      !member?.permissions?.has(PermissionFlagsBits.ModerateMembers) &&
      !member?.permissions?.has(PermissionFlagsBits.Administrator)
    ) {
      return replyContext(context, isSlash, {
        content: '❌ You need the **Timeout Members (Moderate Members)** permission to manage AutoMod.',
      });
    }

    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply({ ephemeral: true });
    }

    const guildId = context.guild?.id || context._message?.guild?.id;
    const { action, word } = extractActionAndWord(context);

    if (action === 'add') {
      if (!word) {
        return replyContext(context, isSlash, {
          content: '⚠️ Provide a word to censor. Example: `mmautomod add badword`',
        });
      }
      const saved = await addBannedWord(guildId, word);
      return replyContext(context, isSlash, {
        content: `✅ Added **\`${saved}\`** to the AutoMod censorship list (1-minute timeout + message delete).`,
      });
    }

    if (action === 'remove' || action === 'delete' || action === 'del') {
      if (!word) {
        return replyContext(context, isSlash, {
          content: '⚠️ Provide a word to remove. Example: `mmautomod remove badword`',
        });
      }
      const removed = await removeBannedWord(guildId, word);
      return replyContext(context, isSlash, {
        content: removed
          ? `🗑️ Removed **\`${word.toLowerCase()}\`** from the censorship list.`
          : `⚠️ **\`${word.toLowerCase()}\`** was not in the censorship list.`,
      });
    }

    const words = [...(await getBannedWords(guildId))];
    const embed = new EmbedBuilder()
      .setColor('#ff5252')
      .setTitle('🛡️ AutoMod Censorship List')
      .setDescription(
        words.length > 0
          ? words.map((w) => `• \`${w}\``).join('\n')
          : 'No censored words configured yet.',
      )
      .setFooter({ text: 'Action: Delete message + 1-minute timeout' });

    return replyContext(context, isSlash, { embeds: [embed] });
  },
};
