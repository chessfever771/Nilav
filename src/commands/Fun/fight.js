import { SlashCommandBuilder } from 'discord.js';
import { successEmbed, warningEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const EMBED_DESCRIPTION_LIMIT = 4096;

export default {
  data: new SlashCommandBuilder()
    .setName('fight')
    .setDescription('Starts a simulated 1v1 text-based battle.')
    .addUserOption((option) =>
      option
        .setName('opponent')
        .setDescription('The user to fight.')
        .setRequired(true),
    ),
  category: 'Fun',

  async execute(interaction) {
    await InteractionHelper.safeDefer(interaction);

    const challenger = interaction.user;
    const opponent = interaction.options.getUser('opponent');

    if (challenger.id === opponent.id) {
      const embed = warningEmbed(
        '⚔️ Invalid Challenge',
        `**${challenger.username}**, you can't fight yourself! That's a draw before it even starts.`,
      );
      return await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    }

    if (opponent.bot) {
      const embed = warningEmbed(
        '⚔️ Invalid Opponent',
        "You can't fight bots! Challenge a real person instead.",
      );
      return await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    }

    const hp = {
      [challenger.id]: 100,
      [opponent.id]: 100,
    };

    const actions = [
      'throws a wild punch at',
      'lands a critical hit on',
      'casts a quick spell on',
      'parries and counterattacks',
    ];

    const log = [
      `💥 **${challenger.username}** challenges **${opponent.username}** to a duel! (100 HP each)`,
    ];

    const maxRounds = 7;
    for (let i = 1; i <= maxRounds; i++) {
      const challengerAttacks = rand(0, 1) === 0;
      const attacker = challengerAttacks ? challenger : opponent;
      const target = challengerAttacks ? opponent : challenger;
      const hitDamage = rand(14, 34);
      hp[target.id] = Math.max(0, hp[target.id] - hitDamage);

      const action = actions[rand(0, actions.length - 1)];
      log.push(
        `\n**Round ${i}:** ${attacker.username} ${action} ${target.username} for **${hitDamage}** damage! (${target.username}: ${hp[target.id]} HP)`,
      );

      if (hp[target.id] === 0) {
        break;
      }
    }

    const challengerWon = hp[challenger.id] >= hp[opponent.id];
    const winner = challengerWon ? challenger : opponent;
    const loser = challengerWon ? opponent : challenger;

    const outcomeText = log.join('\n');
    const winnerText = `👑 **${winner.username}** (${hp[winner.id]} HP) has defeated **${loser.username}** (${hp[loser.id]} HP) and claims victory!`;
    const fullDescription = `${outcomeText}\n\n${winnerText}`;

    const description = fullDescription.length <= EMBED_DESCRIPTION_LIMIT
      ? fullDescription
      : `${fullDescription.slice(0, EMBED_DESCRIPTION_LIMIT - 15)}\n\n...`;

    const embed = successEmbed('🏆 Duel Complete!', description);

    await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    logger.debug(`Fight command executed between ${challenger.id} and ${opponent.id} in guild ${interaction.guildId}`);
  },
};
