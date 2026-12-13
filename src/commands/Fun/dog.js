import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const DOG_TITLES = [
  'Woof! 🐶',
  'Here is a good boy! 🐕',
  'Bork bork! 🐾',
  'Pawsitively adorable! 🦴',
  'A wild pupper appeared! 🐶✨',
];

const BREED_ALIASES = {
  'golden retriever': 'retriever/golden',
  'labrador': 'retriever/labrador',
  'labrador retriever': 'retriever/labrador',
  'german shepherd': 'germanshepherd',
  'shiba inu': 'shiba',
  'french bulldog': 'bulldog/french',
  'english bulldog': 'bulldog/english',
  'boston terrier': 'terrier/boston',
  'yorkshire terrier': 'terrier/yorkshire',
  'jack russell': 'terrier/russell',
  'border collie': 'collie/border',
  'corgi': 'corgi/cardigan',
  'pembroke corgi': 'pembroke',
  'siberian husky': 'husky',
};

function extractBreedQuery(context) {
  const slashBreed = context.options?.getString?.('breed');
  if (slashBreed && slashBreed.trim()) {
    return slashBreed.trim();
  }

  if (Array.isArray(context.args) && context.args.length > 0) {
    return context.args.join(' ').trim();
  }
  if (typeof context.args === 'string' && context.args.trim()) {
    return context.args.trim();
  }

  const rawMsg = context._message || context.message || context;
  const content = (rawMsg?.content || '').trim();
  if (!content) return '';

  const parts = content.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ').trim() : '';
}

function normalizeBreedPath(rawBreed) {
  const cleaned = rawBreed.toLowerCase().replace(/[^a-z\s-]/g, '').trim();
  if (!cleaned) return '';
  if (BREED_ALIASES[cleaned]) {
    return BREED_ALIASES[cleaned];
  }
  const words = cleaned.split(/\s+/);
  if (words.length === 2) {
    return `${words[1]}/${words[0]}`;
  }
  return words[0];
}

function formatBreedFromUrl(imageUrl) {
  const match = imageUrl?.match(/\/breeds\/([^/]+)\//i);
  if (!match?.[1]) return null;
  return match[1]
    .split('-')
    .reverse()
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

async function fetchDogImage(rawBreed) {
  if (rawBreed) {
    const breedPath = normalizeBreedPath(rawBreed);
    const res = await fetch(`https://dog.ceo/api/breed/${breedPath}/images/random`, {
      headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
      signal: AbortSignal.timeout(5000),
    });

    if (res.status === 404) {
      return { notFound: true };
    }
    if (!res.ok) {
      throw new Error(`Dog CEO HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data?.status === 'success' && data?.message) {
      return {
        imageUrl: data.message,
        breedName: formatBreedFromUrl(data.message) || rawBreed,
      };
    }
    return { notFound: true };
  }

  try {
    const res = await fetch('https://dog.ceo/api/breeds/image/random', {
      headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Dog CEO HTTP ${res.status}`);
    const data = await res.json();
    if (data?.status === 'success' && data?.message) {
      return {
        imageUrl: data.message,
        breedName: formatBreedFromUrl(data.message),
      };
    }
  } catch {
    // Fall back to random.dog if Dog CEO times out.
  }

  const backupRes = await fetch('https://random.dog/woof.json?filter=mp4,webm', {
    headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
    signal: AbortSignal.timeout(5000),
  });
  if (!backupRes.ok) {
    throw new Error(`random.dog HTTP ${backupRes.status}`);
  }
  const backupData = await backupRes.json();
  if (!backupData?.url) {
    throw new Error('No image URL returned');
  }

  return {
    imageUrl: backupData.url,
    breedName: null,
  };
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
    .setName('dog')
    .setDescription('Get a random cute dog picture!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('breed')
        .setDescription('Optional dog breed (e.g., husky, corgi, golden retriever)')
        .setRequired(false),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const rawBreed = extractBreedQuery(context);

    try {
      const result = await fetchDogImage(rawBreed);

      if (result?.notFound) {
        return replyContext(context, isSlash, {
          content: `❌ Could not find the breed **"${rawBreed}"**. Try \`/dog\` without a breed for a random pup!`,
        });
      }

      const title = DOG_TITLES[Math.floor(Math.random() * DOG_TITLES.length)];
      const embed = new EmbedBuilder()
        .setColor('#f39c12')
        .setTitle(title)
        .setImage(result.imageUrl);

      if (result.breedName) {
        embed.setFooter({ text: `Breed: ${result.breedName}` });
      }

      await replyContext(context, isSlash, { embeds: [embed] });
    } catch {
      await replyContext(context, isSlash, {
        content: '⚠️ Could not fetch a dog picture right now. Try again in a moment!',
      });
    }
  },
};
