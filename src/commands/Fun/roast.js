import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const GEMINI_MODELS = [
  process.env.GEMINI_MODEL?.trim(),
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
].filter(Boolean);

const FALLBACK_ROASTS = [
  (t) => `<@${t.id}>, you're the living proof that evolution can hit the reverse gear.`,
  (t) => `<@${t.id}> brings everyone in the voice channel immense joy—the exact second they disconnect.`,
  (t) => `<@${t.id}> has two brain cells left and both are actively fighting for third place.`,
  (t) => `<@${t.id}>, your Wi-Fi packet loss is still more consistent than your decision-making.`,
  (t) => `<@${t.id}>, if your life had a tutorial, even the NPCs would skip it out of secondhand embarrassment.`,
  (t) => `<@${t.id}>, somewhere out there a tree is working a double shift just to replace the oxygen you waste.`,
  (t) => `<@${t.id}>, you type with the confidence of someone who hasn't checked the scoreboard once.`,
  (t) => `<@${t.id}>, you're the human equivalent of a Windows update at 2 AM—unwanted, slow, and breaking everything.`,
  (t) => `<@${t.id}>, even auto-correct gave up trying to salvage your takes.`,
  (t) => `<@${t.id}>, if common sense were taxed, you'd qualify for a full refund.`,
  (t) => `<@${t.id}>, I’d explain why you’re wrong, but I neither have the time nor the crayons.`,
  (t) => `<@${t.id}>, your peak achievement today was successfully breathing without a guide.`,
];

const SELF_ROAST_LINES = [
  (u) => `<@${u.id}> tried to roast themselves—honestly, even AI couldn't add much to that tragedy.`,
  (u) => `<@${u.id}> is doing friendly fire in chat because nobody else wanted to waste ammo on them.`,
];

const ROAST_SYSTEM_PROMPT = [
  'You are a ruthless, razor-sharp Comedy Central roast comedian inside a Discord server.',
  'Deliver ONE brutal, devastating, hilarious roast aimed directly at the target user.',
  'Rules:',
  '- Be merciless, savage, clever, and punchy (maximum 2 to 3 short sentences).',
  '- Weaponize their message, reason/context, username, or roles if provided.',
  '- Never use corny dad jokes, cheesy rhymes, preachy disclaimers, or robotic intros.',
  '- Output ONLY the roast text itself—no quotes, no intro, no moralizing.',
  '- Stay within Discord rules (no slurs, hate speech against protected groups, or self-harm encouragement).',
].join('\n');

async function generateGeminiRoast({ targetName, username, rolesText, repliedText, customContext }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const contextLines = [
    `Target Display Name: ${targetName}`,
    `Target Username: ${username}`,
  ];
  if (rolesText) contextLines.push(`Server Roles: ${rolesText}`);
  if (repliedText) contextLines.push(`Message They Just Sent in Chat: "${repliedText.slice(0, 400)}"`);
  if (customContext) contextLines.push(`Specific Reason / Ammo to Roast Them About: "${customContext.slice(0, 300)}"`);

  const userPrompt = `${contextLines.join('\n')}\n\nDestroy them with a brutal roast.`;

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
              parts: [{ text: ROAST_SYSTEM_PROMPT }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: userPrompt }],
              },
            ],
            generationConfig: {
              temperature: 1.15,
              maxOutputTokens: 180,
            },
            safetySettings: [
              { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
              { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
              { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
              { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
            ],
          }),
          signal: AbortSignal.timeout(7000),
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
      // Try next fallback model if timeout or network error occurs.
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

  // 1. Slash command handling
  if (context.options) {
    const customContext = context.options.getString?.('context')?.trim() || '';
    const member = context.options.getMember?.('target');
    if (member) {
      return { target: member, repliedText: '', customContext };
    }
    const user = context.options.getUser?.('target');
    if (user) {
      const fetched = guild ? (await guild.members.fetch(user.id).catch(() => null)) || user : user;
      return { target: fetched, repliedText: '', customContext };
    }
    return { notFoundQuery: '' };
  }

  const rawMsg = context._message || context.message || context;
  const rawArgs = getRawPrefixArgs(context);

  // 2. Prefix command with @mention (supports `mmroast @user optional reason`)
  const mentions = rawMsg?.mentions;
  if (mentions?.members?.size > 0 || mentions?.users?.size > 0) {
    const target =
      mentions.members?.first() ||
      (guild ? (await guild.members.fetch(mentions.users.first().id).catch(() => null)) || mentions.users.first() : mentions.users.first());
    const customContext = rawArgs.replace(/<@!?\d{17,20}>/g, '').trim();
    return { target, repliedText: '', customContext };
  }

  // 3. Prefix command replying to someone's message (`mmroast` or `mmroast optional reason`)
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

  if (!rawArgs) {
    return { notFoundQuery: '' };
  }

  if (!guild) {
    return { notFoundQuery: rawArgs };
  }

  // 4. ID or username lookup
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
  if (cachedExact) {
    return { target: cachedExact, repliedText: '', customContext: '' };
  }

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
    .setName('roast')
    .setDescription('Unleash a brutal Gemini AI roast on a member!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('target').setDescription('Member to obliterate').setRequired(false),
    )
    .addStringOption((opt) =>
      opt
        .setName('context')
        .setDescription('Optional reason or topic to roast them about (e.g., missed every shot)')
        .setRequired(false),
    ),
  category: 'Fun',

  async execute(context) {
    const isSlash = Boolean(context.isChatInputCommand?.());
    if (isSlash && !context.deferred && !context.replied) {
      await context.deferReply();
    }

    const author = context.user || context.author || context._message?.author || context.message?.author;
    const clientUser = context.client?.user || context._message?.client?.user;
    const resolved = await resolveTargetAndContext(context);

    if (!resolved || 'notFoundQuery' in resolved) {
      const missing = resolved?.notFoundQuery;
      const msg = missing
        ? `❌ Could not find any member matching **"${missing}"** in this server.`
        : '⚠️ Mention a member (`mmroast @user`), pass a reason (`mmroast @user skill issue`), or reply to their message with `mmroast`.';
      return replyContext(context, isSlash, { content: msg });
    }

    const { target, repliedText, customContext } = resolved;
    const targetUser = target.user || target;
    const displayName = target.displayName || targetUser.globalName || targetUser.username;

    if (targetUser.id === author.id) {
      const selfLine = SELF_ROAST_LINES[Math.floor(Math.random() * SELF_ROAST_LINES.length)](author);
      const embed = new EmbedBuilder()
        .setColor('#ff7043')
        .setTitle('🔥 Self-Roast')
        .setDescription(selfLine);
      return replyContext(context, isSlash, { embeds: [embed] });
    }

    const rolesText = target.roles?.cache
      ? target.roles.cache
          .filter((r) => r.name !== '@everyone')
          .map((r) => r.name)
          .slice(0, 6)
          .join(', ')
      : '';

    // Uno Reverse if someone tries to roast the bot itself
    if (clientUser && targetUser.id === clientUser.id) {
      const authorDisplay =
        context.member?.displayName ||
        context._message?.member?.displayName ||
        author.globalName ||
        author.username;

      const aiRebound = await generateGeminiRoast({
        targetName: authorDisplay,
        username: author.username,
        rolesText: '',
        repliedText: '',
        customContext: 'Tried to roast an AI bot and failed miserably',
      });

      const reboundText =
        aiRebound ||
        FALLBACK_ROASTS[Math.floor(Math.random() * FALLBACK_ROASTS.length)](author);

      const embed = new EmbedBuilder()
        .setColor('#d50000')
        .setTitle('🔄 UNO REVERSE!')
        .setDescription(`Nice try <@${author.id}>, you really tried to roast the bot.\n\n🔥 <@${author.id}>, ${reboundText}`)
        .setFooter({ text: aiRebound ? 'Gemini AI Brutal Mode' : 'Bot Defense System' });

      return replyContext(context, isSlash, { embeds: [embed] });
    }

    const aiRoast = await generateGeminiRoast({
      targetName: displayName,
      username: targetUser.username,
      rolesText,
      repliedText,
      customContext,
    });

    const finalBody = aiRoast
      ? `🔥 <@${targetUser.id}> — ${aiRoast}`
      : `🔥 ${FALLBACK_ROASTS[Math.floor(Math.random() * FALLBACK_ROASTS.length)](targetUser)}`;

    const embed = new EmbedBuilder()
      .setColor('#ff1744')
      .setDescription(finalBody)
      .setFooter({
        text: `${aiRoast ? 'Gemini AI Brutal Mode • ' : ''}Roasted by ${author.username}`,
      });

    await replyContext(context, isSlash, { embeds: [embed] });
  },
};
