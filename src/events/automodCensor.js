import { Events, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { findMatchedWord } from '../utils/automodStore.js';

const TIMEOUT_DURATION_MS = 60 * 1000; // 1 minute

export default {
  name: Events.MessageCreate,
  once: false,

  async execute(message) {
    if (!message.guild || message.author?.bot || !message.content) return;

    const member =
      message.member ||
      (await message.guild.members.fetch(message.author.id).catch(() => null));

    // Skip server moderators and administrators
    if (
      member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      member?.permissions?.has(PermissionFlagsBits.ManageMessages) ||
      member?.permissions?.has(PermissionFlagsBits.ModerateMembers)
    ) {
      return;
    }

    const matchedWord = await findMatchedWord(message.content, message.guild.id);
    if (!matchedWord) return;

    // 1. Delete the censored message
    await message.delete().catch(() => {});

    // 2. Timeout the member for 1 minute (if role hierarchy allows it)
    let timedOut = false;
    if (member?.moderatable) {
      try {
        await member.timeout(
          TIMEOUT_DURATION_MS,
          `AutoMod censorship triggered (${matchedWord})`,
        );
        timedOut = true;
      } catch {
        // Bot lacks Moderate Members permission or target outranks bot
      }
    }

    // 3. Send a brief notice that auto-deletes after 6 seconds
    const embed = new EmbedBuilder()
      .setColor('#ff1744')
      .setDescription(
        timedOut
          ? `🚫 <@${message.author.id}>, that word is censored here. Your message was deleted and you have been **timed out for 1 minute**.`
          : `🚫 <@${message.author.id}>, that word is censored here. Your message was deleted.`,
      );

    const notice = await message.channel.send({ embeds: [embed] }).catch(() => null);
    if (notice) {
      setTimeout(() => notice.delete().catch(() => {}), 6000);
    }
  },
};
