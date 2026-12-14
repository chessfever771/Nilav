import pg from 'pg';

const { Pool } = pg;

// Starter words applied automatically to every server (customize or manage via /automod)
const DEFAULT_BANNED_WORDS = [
  'badword1',
  'badword2',
];

const guildWordCache = new Map();
let pool = null;
let tableReady = false;

function getPool() {
  if (!pool && process.env.DATABASE_URL) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL.includes('localhost')
        ? false
        : { rejectUnauthorized: false },
    });
  }
  return pool;
}

async function ensureTable() {
  const db = getPool();
  if (!db || tableReady) return;
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS automod_banned_words (
        guild_id TEXT NOT NULL,
        word TEXT NOT NULL,
        PRIMARY KEY (guild_id, word)
      );
    `);
    tableReady = true;
  } catch (err) {
    console.error('[AutoMod] Failed to initialize database table:', err.message);
  }
}

export function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function getBannedWords(guildId) {
  if (guildWordCache.has(guildId)) {
    return guildWordCache.get(guildId);
  }

  const words = new Set(DEFAULT_BANNED_WORDS.map((w) => normalizeText(w)).filter(Boolean));
  const db = getPool();

  if (db) {
    try {
      await ensureTable();
      const res = await db.query(
        'SELECT word FROM automod_banned_words WHERE guild_id = $1',
        [guildId],
      );
      for (const row of res.rows) {
        if (row.word) words.add(row.word);
      }
    } catch (err) {
      console.error('[AutoMod] Failed to load words from DB:', err.message);
    }
  }

  guildWordCache.set(guildId, words);
  return words;
}

export async function addBannedWord(guildId, rawWord) {
  const clean = normalizeText(rawWord);
  if (!clean) return null;

  const words = await getBannedWords(guildId);
  words.add(clean);

  const db = getPool();
  if (db) {
    try {
      await ensureTable();
      await db.query(
        'INSERT INTO automod_banned_words (guild_id, word) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [guildId, clean],
      );
    } catch (err) {
      console.error('[AutoMod] Failed to save word to DB:', err.message);
    }
  }

  return clean;
}

export async function removeBannedWord(guildId, rawWord) {
  const clean = normalizeText(rawWord);
  if (!clean) return false;

  const words = await getBannedWords(guildId);
  const existed = words.delete(clean);

  const db = getPool();
  if (db) {
    try {
      await ensureTable();
      await db.query(
        'DELETE FROM automod_banned_words WHERE guild_id = $1 AND word = $2',
        [guildId, clean],
      );
    } catch (err) {
      console.error('[AutoMod] Failed to delete word from DB:', err.message);
    }
  }

  return existed;
}

export async function findMatchedWord(content, guildId) {
  if (!content || !guildId) return null;

  const normalizedContent = normalizeText(content);
  if (!normalizedContent) return null;

  const bannedSet = await getBannedWords(guildId);
  for (const banned of bannedSet) {
    const escaped = banned.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`, 'i');
    if (pattern.test(normalizedContent)) {
      return banned;
    }
  }

  return null;
}
