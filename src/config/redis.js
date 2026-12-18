const { createClient } = require('redis');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const redisClient = createClient({ url: REDIS_URL });
redisClient.on('error', (err) => console.error('Redis Client Error:', err.message));

async function connectRedis() {
  await redisClient.connect();
  return redisClient;
}

module.exports = { redisClient, connectRedis };
