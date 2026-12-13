import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

const phrases = [
  (u, t) => `*gives* <@${t.id}> *soft headpats* ✨`,
  (u, t) => `Sending 100% pure headpat energy to <@${t.id}>! ✨`,
  (u, t) => `*gently pats* <@${t.id}>*'s head! Good job~* 🌸`,
  (u, t) => `*comforts* <@${t.id}> *with warm, cozy headpats* 💖`,
  (u, t) => `*softly pats* <@${t.id}> *on the head* ( ´ ▽ \` )ﾉ`,
];

async function resolveMember(context, query) {
  const msg = context.message || context;
  const guild = context.guild || msg.guild;
  if (!guild) return null;

  const mentions = msg.mentions || context.mentions;
  if (mentions?.members?.size > 0) return mentions.members.first();
  if (mentions?.users?.size > 0) {
    const user = mentions.users.first();
    return (await guild.members.fetch(user.id).catch(() => null)) || user;
  }

  const cleanQuery = (typeof query === 'string' ? query : '').trim();
  if (!cleanQuery) return null;

  const cleanId = cleanQuery.replace(/[<@!>]/g, '');
  if (/^\d{17,20}$/.test(cleanId)) {
    const byId = await guild.members.fetch(cleanId).catch(() => null);
    if (byId) return byId;
  }

  const search = cleanQuery.toLowerCase();
  const cached = guild.members.cache.find((m) =>
    m.user?.username?.toLowerCase() === search ||
    m.user?.globalName?.toLowerCase() === search ||
    m.displayName?.toLowerCase() === search ||
    (m.nickname && m.nickname.toLowerCase() === search),
  );
  if (cached) return cached;

  try {
    const fetched = await guild.members.fetch({ query: cleanQuery, limit: 1 });
    return fetched.first() || null;
  } catch {
    return null;
  }
}

export default {
  data: new SlashCommandBuilder()
    .setName('pat')
    .setDescription('Give someone a gentle headpat!')
    .setDMPermission(false)
    .addUserOption((opt) => opt.setName('target').setDescription('Member to pat').setRequired(true)),
  category: 'Fun',

  async execute(context, args) {
    const isInteraction = Boolean(context.isChatInputCommand?.());
    const author = isInteraction ? context.user : (context.author || context.user || context.message?.author);
    const channel = context.channel || context.message?.channel;

    let targetMember = null;
    if (isInteraction) {
      await context.deferReply();
      targetMember = context.options.getMember('target') || context.options.getUser('target');
    } else {
      const targetQuery = Array.isArray(args) ? args.join(' ').trim() : (args || '').trim();
      targetMember = await resolveMember(context, targetQuery);

      if (!targetMember) {
        const replyFn = (content) => (context.reply ? context.reply(content) : channel.send(content));
        return replyFn(
          targetQuery
            ? `❌ Could not find any member matching **"${targetQuery}"** in this server.`
            : '⚠️ Please mention a member or provide their username.',
        );
      }
    }

    const targetUser = targetMember.user || targetMember;
    if (targetUser.id === author.id) {
      const selfMsg = "*pats your own head gently* (っ´ω`)ﾉ You're doing great!";
      return isInteraction ? context.editReply(selfMsg) : (context.reply ? context.reply(selfMsg) : channel.send(selfMsg));
    }

    try {
      const res = await fetch('https://nekos.best/api/v2/pat', {
        headers: { 'User-Agent': 'TitanBot/1.0 (DiscordBot)' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const gifUrl = data?.results?.[0]?.url;

      const line = phrases[Math.floor(Math.random() * phrases.length)](author, targetUser);
      const embed = new EmbedBuilder().setColor('#ff4081').setDescription(line);
      if (gifUrl) embed.setImage(gifUrl);

      if (isInteraction) await context.editReply({ embeds: [embed] });
      else await channel.send({ embeds: [embed] });
    } catch {
      const fallback = `*gives* <@${targetUser.id}> *soft headpats* ✨`;
      if (isInteraction) await context.editReply(fallback);
      else await channel.send(fallback);
    }
  },
};
