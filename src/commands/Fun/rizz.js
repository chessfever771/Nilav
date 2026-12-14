import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const GEMINI_MODELS = [
  process.env.GEMINI_MODEL?.trim(),
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
].filter(Boolean);

const FALLBACK_RIZZ_LINES = [
  (u, t) => `<@${u.id}> looks at <@${t.id}>: *"Are you a Wi-Fi signal? Because I’m feeling a strong connection."* 📶✨`,
  (u, t) => `<@${u.id}> leans in to <@${t.id}>: *"Do you have a map? I just got completely lost in your eyes."* 🗺️💖`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Are you made of copper and tellurium? Because you’re Cu-Te."* 🧪💫`,
  (u, t) => `<@${u.id}> smirks at <@${t.id}>: *"I was going to say something really sweet, but you’re already sweeter than anything I had planned."* 🍯🔥`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"If being fine were a crime, you’d be serving a life sentence with no parole."* 🚨💘`,
  (u, t) => `<@${u.id}> whispers to <@${t.id}>: *"Is your name Google? Because you’ve got everything I’ve been searching for."* 🔍✨`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Forget butterflies—you just gave me the entire zoo."* 🦋💓`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"My ping dropped to 1ms the second you joined the chat."* ⚡❤️`,
  (u, t) => `<@${u.id}> to <@${t.id}>: *"Even a 100-pull gacha banner couldn't drop someone as rare as you."* 🌟💎`,
];

const RIZZ_ENDPOINTS = [
  'https://nekos.best/api/v2/wink',
  'https://nekos.best/api/v2/blush',
];

const RIZZ_SYSTEM_PROMPT = [
  'You are an effortlessly smooth, witty charisma coach inside a Discord server.',
  'Write ONE clever, memorable pickup / rizz line for the sender to drop on the target.',
  'Rules:',
  '- Keep it bold, witty, playful, and punchy (1 to 2 sentences max).',
  '- If the target just sent a message in chat, smoothly flip their exact words into a flirtatious comeback.',
  '- Match the requested vibe if provided (smooth, unhinged, anime, or nerdy).',
  '- Output ONLY the pickup line itself—no quotes, no intro, no explanation.',
  '- Keep it PG-13 and compliant with Discord rules.',
].join('\n');

async function generateGeminiRizz({ senderName, targetName, repliedText, customContext }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const lines = [
    `Sender: ${senderName}`,
    `Target: ${targetName}`,
  ];
  if (repliedText) lines.push(`Message Target Just Sent: "${repliedText.slice(0, 350)}"`);
  if (customContext) lines.push(`Vibe / Topic: "${customContext.slice(0, 200)}"`);

  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: RIZZ_SYSTEM_PROMPT }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: `${lines.join('\n')}\n\nDrop the rizz line.` }],
              },
            ],
            generationConfig: {
              temperature: 1.1,
              maxOutputTokens: 140,
            },
            safetySettings: [
              { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
              { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
              { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
              { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
            ],
          }),
          signal: AbortSignal.timeout(6500),
        },
      );

      if (!res.ok) continue;

      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('')
        .trim();

      if (text) {
        return text.replace(/^["']|["']$/g, '').trim();
      }
    } catch {
      // Fall back to next model if request times out.
    }
  }

  return null;
}

function getRawPrefixArgs(context) {
  if (Array.isArray(context.args) && context.args.length > 0) {
    return context.args.join(' ').trim();
  }
  if (typeof context.args === 'string' && context.args.trim()) {
    return context.args.trim();
  }
  const rawMsg = context._message || context.message || context;
  const content = (rawMsg?.content || '').trim();
  const parts = content.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ').trim() : '';
}

async function resolveTargetAndContext(context) {
  const guild = context.guild || context._message?.guild || context.message?.guild;

  if (context.options) {
    const customContext = context.options.getString?.('vibe')?.trim() || '';
    const member = context.options.getMember?.('target');
    if (member) return { target: member, repliedText: '', customContext };

    const user = context.options.getUser?.('target');
    if (user) {
      const fetched = guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
      return { target: fetched, repliedText: '', customContext };
    }
    return { notFoundQuery: '' };
  }

  const rawMsg = context._message || context.message || context;
  const rawArgs = getRawPrefixArgs(context);

  const mentions = rawMsg?.mentions;
  if (mentions?.members?.size > 0 || mentions?.users?.size > 0) {
    const target =
      mentions.members?.first() ||
      (guild ? (await guild.members.fetch(mentions.users.first().id).catch(() => null)) || mentions.users.first() : mentions.users.first());
    const customContext = rawArgs.replace(/<@!?\d{17,20}>/g, '').trim();
    return { target, repliedText: '', customContext };
  }

  if (rawMsg?.reference?.messageId && rawMsg?.channel?.messages) {
    const repliedMsg = await rawMsg.channel.messages.fetch(rawMsg.reference.messageId).catch(() => null);
    if (repliedMsg?.author) {
      const target = repliedMsg.member || repliedMsg.author;
      const repliedText =
        repliedMsg.content?.trim() ||
        repliedMsg.embeds?.[0]?.description?.trim() ||
        '';
      return { target, repliedText, customContext: rawArgs };
    }
  }

  if (!rawArgs) return { notFoundQuery: '' };
  if (!guild) return { notFoundQuery: rawArgs };

  const firstToken = rawArgs.split(/\s+/)[0];
  const restTokens = rawArgs.split(/\s+/).slice(1).join(' ').trim();
  const cleanId = firstToken.replace(/[<@!>]/g, '');

  if (/^\d{17,20}$/.test(cleanId)) {
    const byId = await guild.members.fetch(cleanId).catch(() => null);
    if (byId) return { target: byId, repliedText: '', customContext: restTokens };
    const client = context.client || rawMsg?.client;
    if (client) {
      const userById = await client.users.fetch(cleanId).catch(() => null);
      if (userById) return { target: userById, repliedText: '', customContext: restTokens };
    }
  }

  const fullSearch = rawArgs.toLowerCase();
  const cachedExact = guild.members.cache.find((m) =>
    m.user?.username?.toLowerCase() === fullSearch ||
    m.user?.globalName?.toLowerCase() === fullSearch ||
    m.displayName?.toLowerCase() === fullSearch ||
    (m.nickname && m.nickname.toLowerCase() === fullSearch),
  );
  if (cachedExact) return { target: cachedExact, repliedText: '', customContext: '' };

  try {
    const searchResults = await guild.members.search({ query: firstToken, limit: 10 });
    if (searchResults?.size > 0) {
      const exact = searchResults.find((m) =>
        m.user?.username?.toLowerCase() === fullSearch ||
        m.user?.globalName?.toLowerCase() === fullSearch ||
        m.displayName?.toLowerCase() === fullSearch ||
        m.user?.username?.toLowerCase() === firstToken.toLowerCase() ||
        m.displayName?.toLowerCase() === firstToken.toLowerCase(),
      );
      const picked = exact || searchResults.first();
      const usedFirstTokenOnly = picked.user?.username?.toLowerCase() === firstToken.toLowerCase() ||
        picked.displayName?.toLowerCase() === firstToken.toLowerCase();
      return {
        target: picked,
        repliedText: '',
        customContext: usedFirstTokenOnly ? restTokens : '',
      };
    }
  } catch {}

  return { notFoundQuery: rawArgs };
}

async function fetchRizzGif() {
  const shuffled = [...RIZZ_ENDPOINTS].sort(() => Math.random() - 0.5);
  for (const url of shuffled) {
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
    } catch {
      // Try next endpoint if request times out.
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
    .setName('rizz')
    .setDescription('Shoot your shot with a custom Gemini AI rizz line!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to rizz up').setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName('vibe')
        .setDescription('Optional vibe or topic (e.g., smooth, unhinged, anime, nerdy)')
        .setRequired(false),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const resolved = await resolveTargetAndContext(context);

    if (!resolved || 'notFoundQuery' in resolved) {
      const missing = resolved?.notFoundQuery;
      const msg = missing
        ? `❌ Could not find any member matching **"${missing}"** in this server.`
        : '⚠️ Mention a member (`mmrizz @user`), add a vibe (`mmrizz @user anime`), or reply to their message with `mmrizz`.';
      return replyContext(context, isSlash, { content: msg });
    }

    const { target, repliedText, customContext } = resolved;
    const targetUser = target.user || target;
    const targetDisplay = target.displayName || targetUser.globalName || targetUser.username;
    const senderDisplay =
      context.member?.displayName ||
      context._message?.member?.displayName ||
      author.globalName ||
      author.username;

    if (targetUser.id === author.id) {
      return replyContext(context, isSlash, {
        content: `<@${author.id}> is practicing rizz lines in front of the mirror again. 🪞✨`,
      });
    }

    const [{ gifUrl, animeName }, aiRizz] = await Promise.all([
      fetchRizzGif(),
      generateGeminiRizz({
        senderName: senderDisplay,
        targetName: targetDisplay,
        repliedText,
        customContext,
      }),
    ]);

    const body = aiRizz
      ? `<@${author.id}> to <@${targetUser.id}>: *"${aiRizz}"* ✨💘`
      : FALLBACK_RIZZ_LINES[Math.floor(Math.random() * FALLBACK_RIZZ_LINES.length)](author, targetUser);

    const footerParts = [];
    if (aiRizz) footerParts.push('Gemini AI Rizz');
    if (animeName) footerParts.push(`Anime: ${animeName}`);

    const embed = new EmbedBuilder()
      .setColor('#ff4081')
      .setDescription(body);

    if (gifUrl) {
      embed.setImage(gifUrl);
    }
    if (footerParts.length > 0) {
      embed.setFooter({ text: footerParts.join(' • ') });
    }

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
