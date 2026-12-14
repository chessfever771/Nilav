import { Events } from 'discord.js';
import { recordEditedMessage } from '../utils/snipeStore.js';

export default {
  name: Events.MessageUpdate,
  once: false,

  async execute(oldMessage, newMessage) {
    recordEditedMessage(oldMessage, newMessage);
  },
};
