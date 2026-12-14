import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const CATEGORY_MAP = {
  any: 'Any',
  programming: 'Programming',
  code: 'Programming',
  dev: 'Programming',
  pun: 'Pun',
  puns: 'Pun',
  misc: 'Misc',
};

function extractCategory(context) {
  const slashCat = context.options?.getString?.('category');
  if (slashCat && CATEGORY_MAP[slashCat.toLowerCase()]) {
    return CATEGORY_MAP[slashCat.toLowerCase()];
  }

  let raw = '';
  if (Array.isArray(context.args) && context.args.length > 0) {
    raw = context.args[0].trim().toLowerCase();
  } else if (typeof context.args === 'string' && context.args.trim()) {
    raw = context.args.trim().split(/\s+/)[0].toLowerCase();
  } else {
    const rawMsg = context._message || context.message || context;
    const content = (rawMsg?.content || '').trim();
    const parts = content.split(/\s+/);
    raw = parts.length > 1 ? parts[1].trim().toLowerCase() : '';
  }

  return CATEGORY_MAP[raw] || 'Any';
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
    .setName('joke')
    .setDescription('Get a random joke or programming pun!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('category')
        .setDescription('Choose a joke category (defaults to random)')
        .setRequired(false)
        .addChoices(
          { name: 'Any', value: 'any' },
          { name: 'Programming', value: 'programming' },
          { name: 'Pun', value: 'pun' },
          { name: 'Miscellaneous', value: 'misc' },
        ),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const category = extractCategory(context);

    try {
      const res = await fetch(`https://v2.jokeapi.dev/joke/${category}?safe-mode`, {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        throw new Error(`JokeAPI HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data?.error) {
        throw new Error(data.message || 'JokeAPI returned an error');
      }

      const description =
        data.type === 'twopart'
          ? `${data.setup}\n\n||${data.delivery}||`
          : data.joke;

      const embed = new EmbedBuilder()
        .setColor('#00bcd4')
        .setTitle(`😂 ${data.category || category} Joke`)
        .setDescription(description)
        .setFooter({
          text: data.type === 'twopart' ? 'Tap the spoiler box to reveal the punchline' : 'Powered by JokeAPI',
        });

      await replyContext(context, isSlash, { embeds: [embed] });
    } catch {
      await replyContext(context, isSlash, {
        content: '⚠️ Could not fetch a joke right now. Try again in a moment!',
      });
    }
  },
};
