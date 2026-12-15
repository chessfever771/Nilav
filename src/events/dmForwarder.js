import { Events, EmbedBuilder } from 'discord.js';

const DM_LOG_CHANNEL_ID = process.env.DM_LOG_CHANNEL_ID?.trim() || '1582431917465272510';

export default {
  name: Events.MessageCreate,
  once: false,

  async execute(message) {
    if (message.author?.bot) return;

    // 1. Two-way relay: Replying to a forwarded DM embed inside channel 1582431917465272510 sends your message back to that user
    if (message.guild && message.channel?.id === DM_LOG_CHANNEL_ID) {
      if (!message.reference?.messageId) return;

      const repliedMsg = await message.channel.messages
        .fetch(message.reference.messageId)
        .catch(() => null);

      if (repliedMsg?.author?.id !== message.client.user?.id) return;

      const footerText = repliedMsg.embeds?.[0]?.footer?.text || '';
      const match = footerText.match(/User ID:\s*(\d{17,20})/);
      if (!match) return;

      const targetUserId = match[1];
      const targetUser = await message.client.users.fetch(targetUserId).catch(() => null);
      if (!targetUser) {
        await message.reply('❌ Could not find that user.').catch(() => {});
        return;
      }

      const files = [...message.attachments.values()].map((a) => a.url);
      if (!message.content?.trim() && files.length === 0) return;

      try {
        await targetUser.send({
          content: message.content?.trim() || undefined,
          files,
        });
        await message.react('✅').catch(() => {});
      } catch {
        await message.reply('❌ Could not deliver reply (their DMs may be closed).').catch(() => {});
      }
      return;
    }

    // 2. Ignore normal server messages outside DMs
    if (message.guild) return;

    // 3. Forward incoming DMs to channel 1582431917465272510 only
    const logChannel = await message.client.channels.fetch(DM_LOG_CHANNEL_ID).catch(() => null);
    if (!logChannel?.isTextBased()) return;

    const attachments = [...message.attachments.values()];
    const imageAttachment = attachments.find(
      (att) =>
        att.contentType?.startsWith('image/') ||
        /\.(png|jpe?g|gif|webp)(?:$|\?)/i.test(att.url || att.name || ''),
    );

    const descriptionParts = [];
    if (message.content?.trim()) {
      descriptionParts.push(message.content.trim().slice(0, 3800));
    } else {
      descriptionParts.push('*(No text — attachment only)*');
    }

    if (attachments.length > 0) {
      const links = attachments.map((att) => `[${att.name || 'file'}](${att.url})`).join(', ');
      descriptionParts.push(`\n**Attachments:** ${links}`);
    }

    const embed = new EmbedBuilder()
      .setColor('#5865f2')
      .setAuthor({
        name: `${message.author.globalName || message.author.username} (@${message.author.username})`,
        iconURL: message.author.displayAvatarURL({ size: 128 }),
      })
      .setDescription(descriptionParts.join('\n'))
      .setFooter({
        text: `User ID: ${message.author.id} • Reply to this message to respond`,
      })
      .setTimestamp();

    if (imageAttachment) {
      embed.setImage(imageAttachment.url);
    }

    await logChannel.send({ embeds: [embed] }).catch(() => {});
  },
};
