import { Events } from 'discord.js';
import { recordDeletedMessage } from '../utils/snipeStore.js';

export default {
  name: Events.MessageDelete,
  once: false,

  async execute(message) {
    recordDeletedMessage(message);
  },
};
