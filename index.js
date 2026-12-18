const express = require('express');
const { MongoClient } = require('mongodb');
const { createClient } = require('redis');

const PORT = Number(process.env.PORT) || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'tp_express';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const CACHE_TTL = Number(process.env.CACHE_TTL) || 3600;
const DUMMYJSON_PRODUCTS_URL = 'https://dummyjson.com/products?limit=0';

const app = express();
app.use(express.json());

let productsCollection;
let redisClient;

/**
 * Format elapsed duration in milliseconds from a bigint hrtime start timestamp.
 */
function formatDuration(startTime) {
  const elapsedNs = process.hrtime.bigint() - startTime;
  const elapsedMs = Number(elapsedNs) / 1e6;
  return `${elapsedMs.toFixed(2)} ms`;
}

/**
 * Redis cache middleware for all GET requests whose URL starts with /products.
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

app.use('/products', productsCacheMiddleware);

/**
 * Seed MongoDB with all products from dummyjson.com/products if they do not already exist.
 */
async function seedProductsHandler(_req, res) {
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

    const result = await productsCollection.bulkWrite(operations, { ordered: false });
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

app.get('/seed/products', seedProductsHandler);
app.post('/seed/products', seedProductsHandler);

/**
 * Retrieve products from MongoDB with optional limit and skip query parameters.
 */
app.get('/products', async (req, res) => {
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
    const [products, total] = await Promise.all([
      productsCollection
        .find({}, { projection: { _id: 0 } })
        .skip(skip)
        .limit(limit)
        .toArray(),
      productsCollection.countDocuments(),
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
});

async function startServer() {
  const mongoClient = new MongoClient(MONGO_URI);
  await mongoClient.connect();
  const db = mongoClient.db(DB_NAME);
  productsCollection = db.collection('products');
  await productsCollection.createIndex({ id: 1 }, { unique: true });

  redisClient = createClient({ url: REDIS_URL });
  redisClient.on('error', (err) => console.error('Redis Client Error:', err.message));
  await redisClient.connect();

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
