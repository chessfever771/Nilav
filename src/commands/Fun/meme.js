import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

function extractSubreddit(context) {
  const slashSub = context.options?.getString?.('subreddit');
  if (slashSub && slashSub.trim()) {
    return slashSub.trim().replace(/^r\//i, '').replace(/[^a-zA-Z0-9_]/g, '');
  }

  let raw = '';
  if (Array.isArray(context.args) && context.args.length > 0) {
    raw = context.args[0].trim();
  } else if (typeof context.args === 'string' && context.args.trim()) {
    raw = context.args.trim().split(/\s+/)[0];
  } else {
    const rawMsg = context._message || context.message || context;
    const content = (rawMsg?.content || '').trim();
    const parts = content.split(/\s+/);
    raw = parts.length > 1 ? parts[1].trim() : '';
  }

  return raw.replace(/^r\//i, '').replace(/[^a-zA-Z0-9_]/g, '');
}

async function fetchCleanMeme(subreddit, allowNsfw) {
  const endpoint = subreddit
    ? `https://meme-api.com/gimme/${encodeURIComponent(subreddit)}`
    : 'https://meme-api.com/gimme';

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(endpoint, {
      headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
      signal: AbortSignal.timeout(5000),
    });

    if (res.status === 404 || res.status === 400) {
      return { invalidSubreddit: true };
    }
    if (!res.ok) {
      throw new Error(`Meme API HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data?.code === 404 || data?.message?.toLowerCase().includes('not found')) {
      return { invalidSubreddit: true };
    }

    if (!data?.url || !/^https?:\/\//i.test(data.url)) {
      continue;
    }

    if (!allowNsfw && data.nsfw) {
      continue;
    }

    return {
      title: data.title || 'Fresh Meme',
      postLink: data.postLink || null,
      imageUrl: data.url,
      subreddit: data.subreddit || subreddit || 'memes',
      ups: typeof data.ups === 'number' ? data.ups : 0,
      author: data.author || 'unknown',
    };
  }

  return { nsfwBlocked: true };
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
    .setName('meme')
    .setDescription('Fetch a fresh meme from Reddit!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('subreddit')
        .setDescription('Optional subreddit name (e.g., memes, dankmemes, animemes)')
        .setRequired(false),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const channel = context.channel || context._message?.channel || context.message?.channel;
    const allowNsfw = Boolean(channel?.nsfw);
    const subreddit = extractSubreddit(context);

    try {
      const meme = await fetchCleanMeme(subreddit, allowNsfw);

      if (meme?.invalidSubreddit) {
        return replyContext(context, isSlash, {
          content: `❌ Could not fetch memes from **r/${subreddit}**. Check the subreddit name or try \`/meme\`.`,
        });
      }

      if (meme?.nsfwBlocked) {
        return replyContext(context, isSlash, {
          content: '⚠️ Only NSFW posts came back from that subreddit. Try again or use an age-restricted channel.',
        });
      }

      const embed = new EmbedBuilder()
        .setColor('#ff4500')
        .setTitle(meme.title.slice(0, 256))
        .setImage(meme.imageUrl)
        .setFooter({
          text: `r/${meme.subreddit} • 👍 ${meme.ups.toLocaleString('en-US')} • u/${meme.author}`,
        });

      if (meme.postLink) {
        embed.setURL(meme.postLink);
      }

      await replyContext(context, isSlash, { embeds: [embed] });
    } catch {
      await replyContext(context, isSlash, {
        content: '⚠️ Could not fetch a meme right now. Try again in a moment!',
      });
    }
  },
};
