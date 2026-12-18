const { redisClient } = require('../config/redis');

function formatDuration(startTime) {
  const elapsedNs = process.hrtime.bigint() - startTime;
  const elapsedMs = Number(elapsedNs) / 1e6;
  return `${elapsedMs.toFixed(2)} ms`;
}

/**
 * Redis cache middleware for GET requests whose URL starts with /products.
 */
async function productsCacheMiddleware(req, res, next) {
  res.locals.startTime = process.hrtime.bigint();

  if (req.method !== 'GET' || !req.originalUrl.startsWith('/products')) {
    return next();
  }

  const cacheKey = req.originalUrl;
  res.locals.cacheKey = cacheKey;

  try {
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      const data = JSON.parse(cached);
      return res.json({
        ...data,
        cache: 'HIT',
        duration: formatDuration(res.locals.startTime),
      });
    }
  } catch (err) {
    console.error('Redis read error:', err.message);
  }

  return next();
}

module.exports = { productsCacheMiddleware, formatDuration };
