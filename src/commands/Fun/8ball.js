import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const RESPONSES = [
  // Positive (#00e676)
  { text: '100% yes. Lock it in.', color: '#00e676' },
  { text: 'Without a doubt—easy W.', color: '#00e676' },
  { text: 'The stars aligned on this one. Go for it.', color: '#00e676' },
  { text: 'Yes, and it won’t even be close.', color: '#00e676' },
  { text: 'Signs point to yes—main character timing.', color: '#00e676' },
  { text: 'Most likely. Don’t fumble it.', color: '#00e676' },
  { text: 'You already know the answer is yes.', color: '#00e676' },

  // Neutral / Cryptic (#ffb300)
  { text: 'Reply hazy—my ping spiked, ask again.', color: '#ffb300' },
  { text: 'Ask again after you get some sleep.', color: '#ffb300' },
  { text: 'I could tell you, but it’s funnier if you find out.', color: '#ffb300' },
  { text: '50/50 coin flip. Pray to RNGesus.', color: '#ffb300' },
  { text: 'Concentrate and ask again without the copium.', color: '#ffb300' },

  // Negative / Savage (#ff1744)
  { text: 'Don’t count on it.', color: '#ff1744' },
  { text: 'My sources say no. Huge L.', color: '#ff1744' },
  { text: 'Outlook not so good—abort mission.', color: '#ff1744' },
  { text: 'Very doubtful. Like, zero percent.', color: '#ff1744' },
  { text: 'No. Stop coping and move on.', color: '#ff1744' },
  { text: 'Even in an alternate universe, still no.', color: '#ff1744' },
];

async function extractQuestion(context) {
  const slashQuestion = context.options?.getString?.('question');
  if (slashQuestion && slashQuestion.trim()) {
    return slashQuestion.trim();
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
    return raw;
  }

  const rawMsg = context._message || context.message || context;
  if (rawMsg?.reference?.messageId && rawMsg?.channel?.messages) {
    const repliedMsg = await rawMsg.channel.messages.fetch(rawMsg.reference.messageId).catch(() => null);
    if (repliedMsg?.content?.trim()) {
      return repliedMsg.content.trim();
    }
  }

  return '';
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
    .setName('8ball')
    .setDescription('Ask the Magic 8-Ball a yes or no question!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt.setName('question').setDescription('Your question for the 8-Ball').setRequired(true),
    ),
  aliases: ['eightball'],
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const question = await extractQuestion(context);

    if (!question) {
      return replyContext(context, isSlash, {
        content: '⚠️ Ask a question first! Example: `mm8ball am I clutching tonight?`',
      });
    }

    const answer = RESPONSES[Math.floor(Math.random() * RESPONSES.length)];
    const cleanQuestion = question.length > 240 ? `${question.slice(0, 237)}...` : question;

    const embed = new EmbedBuilder()
      .setColor(answer.color)
      .setTitle('🎱 Magic 8-Ball')
      .addFields(
        { name: 'Question', value: cleanQuestion, inline: false },
        { name: 'Answer', value: `**${answer.text}**`, inline: false },
      )
      .setFooter({ text: `Asked by ${author.username}` });

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
