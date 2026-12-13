import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const IRL_TITLES = [
  'Certified IRL Baddie ✨',
  'Serving Looks 💅',
  'Main Character Energy 📸',
  'Unmatched Aura 👑',
  'Runway Ready 🔥',
];

const VIBE_CONFIG = {
  glam: {
    pexelsQuery: 'glamour woman fashion portrait',
    commonsQuery: 'filetype:bitmap "red carpet" actress portrait',
  },
  streetwear: {
    pexelsQuery: 'streetwear woman fashion portrait',
    commonsQuery: 'filetype:bitmap "street style" woman fashion',
  },
  editorial: {
    pexelsQuery: 'editorial woman beauty model portrait',
    commonsQuery: 'filetype:bitmap "fashion week" "female model" OR actress',
  },
};

const MALE_TERM_REGEX = /\b(actor|actors|man|men|male|males|menswear|boy|boys|gentleman|gentlemen|husband|father|son|mr)\b/i;
const FEMALE_TERM_REGEX = /\b(actress|actresses|woman|women|female|females|girl|girls|lady|ladies|miss|ms|mrs|queen|goddess|model|pageant|diva)\b/i;

function extractVibe(context) {
  const slashVibe = context.options?.getString?.('vibe');
  if (slashVibe && VIBE_CONFIG[slashVibe.toLowerCase()]) {
    return slashVibe.toLowerCase();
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

  if (raw === 'glam' || raw === 'redcarpet') return 'glam';
  if (raw === 'street' || raw === 'streetwear') return 'streetwear';
  if (raw === 'editorial' || raw === 'runway' || raw === 'model') return 'editorial';

  const keys = Object.keys(VIBE_CONFIG);
  return keys[Math.floor(Math.random() * keys.length)];
}

async function fetchFromPexels(query) {
  const apiKey = process.env.PEXELS_API_KEY?.trim();
  if (!apiKey) return null;

  const page = Math.floor(Math.random() * 5) + 1;
  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=30&page=${page}`;

  const res = await fetch(url, {
    headers: {
      Authorization: apiKey,
      'User-Agent': 'TitanBot/1.0 (DiscordBot)',
    },
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) return null;

  const data = await res.json();
  const photos = (Array.isArray(data?.photos) ? data.photos : []).filter(
    (p) => !MALE_TERM_REGEX.test(p?.alt || ''),
  );
  if (!photos.length) return null;

  const pick = photos[Math.floor(Math.random() * photos.length)];
  const imageUrl = pick?.src?.large2x || pick?.src?.large || pick?.src?.original;
  if (!imageUrl) return null;

  return {
    imageUrl,
    credit: pick.photographer ? `Photo: ${pick.photographer} (Pexels)` : 'Source: Pexels',
  };
}

async function fetchFromCommons(searchQuery) {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: searchQuery,
    gsrnamespace: '6',
    gsrlimit: '50',
    prop: 'imageinfo',
    iiprop: 'url|size',
    iiurlwidth: '1080',
    format: 'json',
  });

  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    headers: {
      'User-Agent': 'TitanBot/1.0 (https://github.com/chessfever771/nilav)',
    },
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    throw new Error(`Wikimedia Commons HTTP ${res.status}`);
  }

  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});

  const validImages = pages
    .map((page) => {
      const info = page?.imageinfo?.[0];
      const imgUrl = info?.thumburl || info?.url;
      return {
        title: page?.title?.replace(/^File:/i, '').replace(/\.[^.]+$/, '') || '',
        imageUrl: imgUrl,
        width: info?.width || 0,
        height: info?.height || 0,
      };
    })
    .filter(
      (item) =>
        item.imageUrl &&
        /\.(jpe?g|png|webp)(?:$|\?)/i.test(item.imageUrl) &&
        item.width >= 500 &&
        item.height >= 500 &&
        !MALE_TERM_REGEX.test(item.title) &&
        FEMALE_TERM_REGEX.test(item.title),
    );

  if (!validImages.length) {
    throw new Error('No suitable female portrait images found');
  }

  const pick = validImages[Math.floor(Math.random() * validImages.length)];
  const cleanLabel = pick.title.length > 60 ? `${pick.title.slice(0, 57)}...` : pick.title;

  return {
    imageUrl: pick.imageUrl,
    credit: cleanLabel ? `${cleanLabel} • Wikimedia Commons` : 'Source: Wikimedia Commons',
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
    .setName('irlbaddie')
    .setDescription('Drop a female IRL fashion, streetwear, or red-carpet portrait!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('vibe')
        .setDescription('Choose a style vibe (defaults to random)')
        .setRequired(false)
        .addChoices(
          { name: 'Glam / Red Carpet', value: 'glam' },
          { name: 'Streetwear', value: 'streetwear' },
          { name: 'Editorial / Runway', value: 'editorial' },
        ),
    ),
  aliases: ['irlbaddies', 'baddieirl'],
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const vibeKey = extractVibe(context);
    const vibe = VIBE_CONFIG[vibeKey] || VIBE_CONFIG.glam;

    try {
      const media =
        (await fetchFromPexels(vibe.pexelsQuery)) ||
        (await fetchFromCommons(vibe.commonsQuery));

      const title = IRL_TITLES[Math.floor(Math.random() * IRL_TITLES.length)];
      const embed = new EmbedBuilder()
        .setColor('#ff2e93')
        .setTitle(title)
        .setImage(media.imageUrl);

      if (media.credit) {
        embed.setFooter({ text: media.credit });
      }

      await replyContext(context, isSlash, { embeds: [embed] });
    } catch {
      await replyContext(context, isSlash, {
        content: '⚠️ Could not fetch an image right now. Try again in a moment!',
      });
    }
  },
};
