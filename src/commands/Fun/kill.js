import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const FINISHER_MODES = {
  shoot: {
    label: 'Gun Barrage',
    color: '#ff6d00',
    endpoints: ['https://nekos.best/api/v2/shoot'],
    phrases: [
      (u, t) => `*draws a sidearm and unloads a point-blank barrage into* <@${t.id}>! 🔫💥 **ELIMINATED!**`,
      (u, t) => `*locks onto* <@${t.id}> *from across the rooftop and pulls the trigger—CRITICAL HEADSHOT!* 🎯💀`,
      (u, t) => `*empowers dual pistols with dark energy and blasts* <@${t.id}> *straight through the wall!* 🔫⚡`,
      (u, t) => `*fires a zero-range energy round that vaporizes* <@${t.id}> *on impact!* 💥🔥`,
      (u, t) => `<@${u.id}> *doesn't even flinch—one clean shot and* <@${t.id}> *hits the floor!* 🔫🩸`,
    ],
  },
  slash: {
    label: 'Sword Slash',
    color: '#ff1744',
    endpoints: ['https://api.waifu.pics/sfw/kill', 'https://nekos.best/api/v2/shoot'],
    phrases: [
      (u, t) => `*unsheathes a cursed katana in a flash of steel—* **FLASH STEP SLASH!** <@${t.id}> *is cleaved in two!* ⚔️🩸`,
      (u, t) => `*vanishes behind* <@${t.id}> *and whispers "Omae wa mou shindeiru..." before sheathing the blade!* 🗡️💀`,
      (u, t) => `*unleashes a crimson crescent slash that bisects* <@${t.id}> *in a single strike!* ⚔️🔥`,
      (u, t) => `*crosses twin blades and executes a 100-hit sword combo, reducing* <@${t.id}> *to dust!* 🗡️💥`,
      (u, t) => `*draws a radiant greatsword and cleaves straight through* <@${t.id}>*'s guard—FATAL SLASH!* ⚔️⚡`,
    ],
  },
  annihilate: {
    label: 'Total Annihilation',
    color: '#b71c1c',
    endpoints: ['https://api.waifu.pics/sfw/kill', 'https://nekos.best/api/v2/shoot'],
    phrases: [
      (u, t) => `*channels overwhelming mana into a point-blank ultimate blast—* **TOTAL ANNIHILATION!** <@${t.id}> *is erased from existence!* 💥🌌`,
      (u, t) => `*calls down an orbital particle beam directly onto* <@${t.id}>! *Not even ashes remain!* ☄️💀`,
      (u, t) => `*detonates a full-power forbidden spell at zero distance—* <@${t.id}> *is completely obliterated!* 🔥💥`,
      (u, t) => `*unleashes maximum output and atomizes* <@${t.id}> *off the battlefield!* ⚡☠️`,
    ],
  },
};

const MODE_ALIASES = {
  shoot: 'shoot',
  gun: 'shoot',
  shot: 'shoot',
  slash: 'slash',
  sword: 'slash',
  katana: 'slash',
  blade: 'slash',
  annihilate: 'annihilate',
  nuke: 'annihilate',
  obliterate: 'annihilate',
};

function parsePrefixArguments(context) {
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

  if (!raw) {
    return { targetQuery: '', modeKey: null };
  }

  const tokens = raw.split(/\s+/);
  const lastToken = tokens[tokens.length - 1].toLowerCase();
  if (tokens.length > 1 && MODE_ALIASES[lastToken]) {
    return {
      targetQuery: tokens.slice(0, -1).join(' ').trim(),
      modeKey: MODE_ALIASES[lastToken],
    };
  }

  return { targetQuery: raw, modeKey: null };
}

async function resolveTarget(context, targetQuery) {
  const guild = context.guild || context._message?.guild || context.message?.guild;

  if (context.options) {
    const member = context.options.getMember?.('target');
    if (member) return member;

    const user = context.options.getUser?.('target');
    if (user) {
      return guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
    }
  }

  const rawMsg = context._message || context.message || context;
  const mentions = rawMsg?.mentions;
  if (mentions?.members?.size > 0) return mentions.members.first();
  if (mentions?.users?.size > 0) {
    const user = mentions.users.first();
    return guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
  }

  if (!targetQuery || !guild) return { notFoundQuery: targetQuery };

  const cleanId = targetQuery.replace(/[<@!>]/g, '');
  if (/^\d{17,20}$/.test(cleanId)) {
    const byId = await guild.members.fetch(cleanId).catch(() => null);
    if (byId) return byId;
    const client = context.client || rawMsg?.client;
    if (client) {
      const userById = await client.users.fetch(cleanId).catch(() => null);
      if (userById) return userById;
    }
  }

  const search = targetQuery.toLowerCase();
  const cached = guild.members.cache.find((m) =>
    m.user?.username?.toLowerCase() === search ||
    m.user?.globalName?.toLowerCase() === search ||
    m.displayName?.toLowerCase() === search ||
    (m.nickname && m.nickname.toLowerCase() === search),
  );
  if (cached) return cached;

  try {
    const searchResults = await guild.members.search({ query: targetQuery, limit: 10 });
    if (searchResults?.size > 0) {
      const exact = searchResults.find((m) =>
        m.user?.username?.toLowerCase() === search ||
        m.user?.globalName?.toLowerCase() === search ||
        m.displayName?.toLowerCase() === search ||
        (m.nickname && m.nickname.toLowerCase() === search),
      );
      return exact || searchResults.first();
    }
  } catch {}

  try {
    const fetched = await guild.members.fetch({ query: targetQuery, limit: 1 });
    if (fetched?.size > 0) return fetched.first();
  } catch {}

  return { notFoundQuery: targetQuery };
}

async function fetchAnimeGif(endpoints) {
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;

      const data = await res.json();
      if (data?.results?.[0]?.url) {
        return {
          gifUrl: data.results[0].url,
          animeName: data.results[0].anime_name || null,
        };
      }
      if (data?.url) {
        return {
          gifUrl: data.url,
          animeName: null,
        };
      }
    } catch {
      // Try next endpoint if request times out or fails.
    }
  }
  return { gifUrl: null, animeName: null };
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
    .setName('kill')
    .setDescription('Annihilate another member with an anime gun barrage, sword slash, or ultimate blast!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to annihilate').setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName('style')
        .setDescription('Choose an anime finisher style (defaults to random)')
        .setRequired(false)
        .addChoices(
          { name: 'Gun Barrage (Shoot)', value: 'shoot' },
          { name: 'Sword Slash (Katana)', value: 'slash' },
          { name: 'Total Annihilation (Ultimate Blast)', value: 'annihilate' },
        ),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const { targetQuery, modeKey: prefixMode } = parsePrefixArguments(context);
    const slashMode = context.options?.getString?.('style') || null;
    const chosenKey = slashMode || prefixMode;

    const resolved = await resolveTarget(context, targetQuery);

    if (!resolved || 'notFoundQuery' in resolved) {
      const missingQuery = resolved?.notFoundQuery;
      const msg = missingQuery
        ? `❌ Could not find any member matching **"${missingQuery}"** in this server.`
        : '⚠️ Please mention a member or provide their username.';
      return replyContext(context, isSlash, { content: msg });
    }

    const targetUser = resolved.user || resolved;
    if (targetUser.id === author.id) {
      return replyContext(context, isSlash, {
        content: '*draws a blade, pauses, and sheathes it* — You cannot annihilate yourself! 🛡️',
      });
    }

    const modeKeys = Object.keys(FINISHER_MODES);
    const activeModeKey = chosenKey && FINISHER_MODES[chosenKey]
      ? chosenKey
      : modeKeys[Math.floor(Math.random() * modeKeys.length)];
    const mode = FINISHER_MODES[activeModeKey];

    const { gifUrl, animeName } = await fetchAnimeGif(mode.endpoints);
    const line = mode.phrases[Math.floor(Math.random() * mode.phrases.length)](author, targetUser);

    const footerText = animeName
      ? `Finisher: ${mode.label} • Anime: ${animeName}`
      : `Finisher: ${mode.label}`;

    const embed = new EmbedBuilder()
      .setColor(mode.color)
      .setDescription(line)
      .setFooter({ text: footerText });

    if (gifUrl) {
      embed.setImage(gifUrl);
    }

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
