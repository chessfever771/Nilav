import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

function toMockingCase(text) {
  let upper = false;
  let result = '';

  for (const char of text) {
    if (/[a-zA-Z]/.test(char)) {
      result += upper ? char.toUpperCase() : char.toLowerCase();
      upper = !upper;
    } else {
      result += char;
    }
  }

  return result;
}

async function resolveTextToMock(context) {
  const slashText = context.options?.getString?.('text');
  if (slashText && slashText.trim()) {
    return { text: slashText.trim(), mockedUser: null };
  }

  let raw = '';
  if (Array.isArray(context.args) && context.args.length > 0) {
    raw = context.args.join(' ').trim();
  } else if (typeof context.args === 'string' && context.args.trim()) {
    raw = context.args.trim();
  } else {
    const rawMsg = context._message || context.message || context;
    const content = (rawMsg?.content || '').trim();
    const parts = content.split(/\s+/);
    raw = parts.length > 1 ? parts.slice(1).join(' ').trim() : '';
  }

  if (raw) {
    return { text: raw, mockedUser: null };
  }

  const rawMsg = context._message || context.message || context;
  if (rawMsg?.reference?.messageId && rawMsg?.channel?.messages) {
    const repliedMsg = await rawMsg.channel.messages.fetch(rawMsg.reference.messageId).catch(() => null);
    if (repliedMsg) {
      const repliedText =
        repliedMsg.content?.trim() ||
        repliedMsg.embeds?.[0]?.description?.trim() ||
        repliedMsg.embeds?.[0]?.title?.trim() ||
        '';
      if (repliedText) {
        return { text: repliedText, mockedUser: repliedMsg.author || null };
      }
    }
  }

  return { text: '', mockedUser: null };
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
    .setName('mock')
    .setDescription('Convert text (or a replied message) into aLtErNaTiNg CaSe!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt.setName('text').setDescription('Text to mock').setRequired(true),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const { text, mockedUser } = await resolveTextToMock(context);

    if (!text) {
      return replyContext(context, isSlash, {
        content: '⚠️ Provide text (`mmmock skill issue`) or reply to someone’s message with `mmmock`.',
      });
    }

    const mocked = toMockingCase(text).slice(0, 3900);
    const footerText = mockedUser
      ? `Mocking ${mockedUser.username} • Requested by ${author.username}`
      : `Requested by ${author.username}`;

    const embed = new EmbedBuilder()
      .setColor('#fdd835')
      .setTitle('🧽 mOcKiNg SpOnGeBoB')
      .setDescription(`**"${mocked}"**`)
      .setFooter({ text: footerText });

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
