const { getProductsCollection } = require('../config/db');
const { redisClient } = require('../config/redis');
const { formatDuration } = require('../middlewares/cache');

const CACHE_TTL = Number(process.env.CACHE_TTL) || 3600;
const DUMMYJSON_PRODUCTS_URL = 'https://dummyjson.com/products?limit=0';

/**
 * Seed MongoDB with all products from dummyjson.com/products if they do not exist.
 */
async function seedProducts(_req, res) {
  try {
    const response = await fetch(DUMMYJSON_PRODUCTS_URL);
    if (!response.ok) {
      return res.status(502).json({
        error: `Failed to fetch products from DummyJSON (status ${response.status})`,
      });
    }

    const data = await response.json();
    const products = Array.isArray(data.products) ? data.products : [];

    if (products.length === 0) {
      return res.json({
        message: 'No products returned from DummyJSON',
        totalFetched: 0,
        inserted: 0,
        alreadyExisting: 0,
      });
    }

    const operations = products.map((product) => ({
      updateOne: {
        filter: { id: product.id },
        update: { $setOnInsert: product },
        upsert: true,
      },
    }));

    const collection = getProductsCollection();
    const result = await collection.bulkWrite(operations, { ordered: false });
    const inserted = result.upsertedCount || 0;

    if (inserted > 0) {
      try {
        for await (const key of redisClient.scanIterator({ MATCH: '/products*' })) {
          await redisClient.del(key);
        }
      } catch (err) {
        console.error('Redis cache invalidation error:', err.message);
      }
    }

    return res.json({
      message: 'Products seeded successfully',
      totalFetched: products.length,
      inserted,
      alreadyExisting: products.length - inserted,
    });
  } catch (err) {
    console.error('Error seeding products:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * Retrieve products from MongoDB with optional limit and skip query parameters.
 */
async function getProducts(req, res) {
  const startTime = res.locals.startTime || process.hrtime.bigint();
  const cacheKey = res.locals.cacheKey || req.originalUrl;

  const { limit: rawLimit, skip: rawSkip } = req.query;

  if (rawLimit !== undefined && !/^\d+$/.test(String(rawLimit))) {
    return res.status(400).json({ error: 'Query parameter "limit" must be a non-negative integer' });
  }
  if (rawSkip !== undefined && !/^\d+$/.test(String(rawSkip))) {
    return res.status(400).json({ error: 'Query parameter "skip" must be a non-negative integer' });
  }

  const limit = rawLimit !== undefined ? Number.parseInt(String(rawLimit), 10) : 30;
  const skip = rawSkip !== undefined ? Number.parseInt(String(rawSkip), 10) : 0;

  try {
    const collection = getProductsCollection();
    const [products, total] = await Promise.all([
      collection.find({}, { projection: { _id: 0 } }).skip(skip).limit(limit).toArray(),
      collection.countDocuments(),
    ]);

    const payload = {
      products,
      total,
      skip,
      limit,
    };

    try {
      await redisClient.set(cacheKey, JSON.stringify(payload), { EX: CACHE_TTL });
    } catch (err) {
      console.error('Redis write error:', err.message);
    }

    return res.json({
      ...payload,
      cache: 'MISS',
      duration: formatDuration(startTime),
    });
  } catch (err) {
    console.error('Error fetching products:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = { seedProducts, getProducts };
