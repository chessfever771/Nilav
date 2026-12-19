import { createRequire } from 'module';
import { GatewayDispatchEvents } from 'discord.js';
import { logger } from '../../utils/logger.js';
import lavalinkConfig from '../../config/music/lavalink.js';
import { setupPlayerHandler } from './playerHandler.js';

const require = createRequire(import.meta.url);
const { Riffy } = require('riffy');

let keepaliveTimer = null;

export function initializeMusic(client) {
    if (!lavalinkConfig.nodes?.length) {
        logger.error('No Lavalink nodes configured. Add lavalink/nodes.json, set LAVALINK_NODES, or set LAVALINK_HOST in your environment.');
        return;
    }

    client.riffy = new Riffy(client, lavalinkConfig.nodes, {
        send: (payload) => {
            const guildId = payload.d?.guild_id;
            if (!guildId) {
                return;
            }

            const guild = client.guilds.cache.get(guildId);
            if (guild?.shard) {
                guild.shard.send(payload);
                return;
            }

            const shardCount = client.ws.shards.size || 1;
            const shardId = Number((BigInt(guildId) >> 22n) % BigInt(shardCount));
            client.ws.shards.get(shardId)?.send(payload);
        },
        defaultSearchPlatform: lavalinkConfig.defaultSearchPlatform || 'ytmsearch',
        restVersion: lavalinkConfig.restVersion || 'v4',
        reconnectTimeout: 5000,
        reconnectTries: 999999,
        bypassChecks: {
            nodeFetchInfo: true,
        },
    });

    setupPlayerHandler(client);

    client.riffy.on('nodeConnect', (node) => {
        logger.info(`✅ Lavalink node connected: ${node.name}`);
    });

    client.riffy.on('nodeReconnect', (node) => {
        logger.warn(`🔄 Reconnecting to Lavalink node: ${node.name}...`);
    });

    client.riffy.on('nodeDisconnect', (node, reason) => {
        logger.warn(`⚠️ Lavalink node disconnected: ${node.name}`, reason || '');
    });

    client.riffy.on('nodeError', (node, error) => {
        logger.error(`❌ Lavalink node error (${node.name}):`, error?.message || error);
    });

    client.on('raw', (packet) => {
        if (
            ![
                GatewayDispatchEvents.VoiceStateUpdate,
                GatewayDispatchEvents.VoiceServerUpdate,
            ].includes(packet.t)
        ) {
            return;
        }
        client.riffy.updateVoiceState(packet);
    });

    client.riffy.on('playerError', (player, error) => {
        logger.error(`Music player error in guild ${player.guildId}:`, error);
    });

    logger.info(`Music initialized with ${lavalinkConfig.nodes.length} Lavalink node(s).`);
}

export function initRiffyAfterReady(client) {
    if (!client.riffy || !client.user?.id) {
        return;
    }

    client.riffy.init(client.user.id);
    logger.info('Riffy voice connection manager initialized.');

    if (keepaliveTimer) {
        clearInterval(keepaliveTimer);
    }

    // Ping open Lavalink WebSockets every 25s so Render's proxy does not close idle sockets,
    // and trigger a reconnect immediately if a node dropped.
    keepaliveTimer = setInterval(() => {
        if (!client.riffy?.nodeMap) return;

        for (const node of client.riffy.nodeMap.values()) {
            try {
                if (node.connected && node.ws?.readyState === 1 && typeof node.ws.ping === 'function') {
                    node.ws.ping();
                } else if (!node.connected && typeof node.connect === 'function') {
                    node.connect();
                }
            } catch {
                // Ignore transient socket state errors during reconnects
            }
        }
    }, 25000);
    keepaliveTimer.unref?.();
}
