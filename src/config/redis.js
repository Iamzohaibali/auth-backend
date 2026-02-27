const Redis = require('ioredis');
const logger = require('../utils/logger');

let redisClient;

const connectRedis = async () => {
  try {
    redisClient = new Redis(process.env.UPSTASH_REDIS_REST_URL, {
      tls: {},
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 200, 1000);
      },
      reconnectOnError: () => false,
    });

    redisClient.on('connect', () => logger.info('Redis (Upstash) connected'));
    redisClient.on('error', (err) => logger.error('Redis error:', err.message));
    redisClient.on('reconnecting', () => logger.warn('Redis reconnecting...'));

    await redisClient.ping();
    logger.info('Redis ping successful');
  } catch (error) {
    logger.error('Redis connection failed:', error.message);
    logger.warn('Running without Redis - some features may be limited');
    redisClient = null;
  }
};

const getRedis = () => redisClient;

const redisSet = async (key, value, expirySeconds = null) => {
  const client = getRedis();
  if (!client) return false;
  try {
    const serialized = typeof value === 'object' ? JSON.stringify(value) : String(value);
    if (expirySeconds) {
      await client.setex(key, expirySeconds, serialized);
    } else {
      await client.set(key, serialized);
    }
    return true;
  } catch (err) {
    logger.error('Redis SET error:', err.message);
    return false;
  }
};

const redisGet = async (key) => {
  const client = getRedis();
  if (!client) return null;
  try {
    const value = await client.get(key);
    if (!value) return null;
    try { return JSON.parse(value); } catch { return value; }
  } catch (err) {
    logger.error('Redis GET error:', err.message);
    return null;
  }
};

const redisDel = async (key) => {
  const client = getRedis();
  if (!client) return false;
  try {
    await client.del(key);
    return true;
  } catch (err) {
    logger.error('Redis DEL error:', err.message);
    return false;
  }
};

const redisExists = async (key) => {
  const client = getRedis();
  if (!client) return false;
  try {
    return (await client.exists(key)) === 1;
  } catch (err) {
    logger.error('Redis EXISTS error:', err.message);
    return false;
  }
};

module.exports = { connectRedis, getRedis, redisSet, redisGet, redisDel, redisExists };