const MAX_SNIPES_PER_CHANNEL = 10;
const SNIPE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

const deletedMessages = new Map();
const editedMessages = new Map();

function pruneExpired(list) {
  const cutoff = Date.now() - SNIPE_TTL_MS;
  while (list.length > 0 && list[list.length - 1].timestamp < cutoff) {
    list.pop();
  }
}

export function recordDeletedMessage(message) {
  if (!message?.guild || message.partial || !message.author || message.author.bot) {
    return;
  }

  const content = message.content?.trim() || '';
  const attachments = [...(message.attachments?.values() || [])];
  if (!content && attachments.length === 0) {
    return;
  }

  const imageAttachment = attachments.find(
    (att) =>
      att.contentType?.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp)(?:$|\?)/i.test(att.url || att.name || ''),
  );

  const entry = {
    authorId: message.author.id,
    authorTag: message.author.username,
    authorName: message.member?.displayName || message.author.globalName || message.author.username,
    authorAvatar: message.author.displayAvatarURL({ size: 128 }),
    content,
    imageUrl: imageAttachment?.proxyURL || imageAttachment?.url || null,
    attachmentLinks: attachments.map((att) => `[${att.name || 'attachment'}](${att.url})`),
    timestamp: Date.now(),
  };

  const list = deletedMessages.get(message.channel.id) || [];
  pruneExpired(list);
  list.unshift(entry);
  if (list.length > MAX_SNIPES_PER_CHANNEL) {
    list.length = MAX_SNIPES_PER_CHANNEL;
  }
  deletedMessages.set(message.channel.id, list);
}

export function getDeletedSnipe(channelId, index = 1) {
  const list = deletedMessages.get(channelId);
  if (!list || list.length === 0) return null;

  pruneExpired(list);
  if (list.length === 0) {
    deletedMessages.delete(channelId);
    return null;
  }

  const safeIndex = Math.max(1, Math.min(index, list.length));
  return {
    entry: list[safeIndex - 1],
    position: safeIndex,
    total: list.length,
  };
}

export function recordEditedMessage(oldMessage, newMessage) {
  if (!newMessage?.guild || oldMessage?.partial || !newMessage.author || newMessage.author.bot) {
    return;
  }

  const before = oldMessage.content?.trim() || '';
  const after = newMessage.content?.trim() || '';

  // Ignore link/embed unfurls where text content did not actually change
  if (!before || !after || before === after) {
    return;
  }

  const entry = {
    authorId: newMessage.author.id,
    authorTag: newMessage.author.username,
    authorName: newMessage.member?.displayName || newMessage.author.globalName || newMessage.author.username,
    authorAvatar: newMessage.author.displayAvatarURL({ size: 128 }),
    before,
    after,
    messageUrl: newMessage.url || null,
    timestamp: Date.now(),
  };

  const list = editedMessages.get(newMessage.channel.id) || [];
  pruneExpired(list);
  list.unshift(entry);
  if (list.length > MAX_SNIPES_PER_CHANNEL) {
    list.length = MAX_SNIPES_PER_CHANNEL;
  }
  editedMessages.set(newMessage.channel.id, list);
}

export function getEditedSnipe(channelId, index = 1) {
  const list = editedMessages.get(channelId);
  if (!list || list.length === 0) return null;

  pruneExpired(list);
  if (list.length === 0) {
    editedMessages.delete(channelId);
    return null;
  }

  const safeIndex = Math.max(1, Math.min(index, list.length));
  return {
    entry: list[safeIndex - 1],
    position: safeIndex,
    total: list.length,
  };
}
