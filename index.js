const app = require('./src/app');
const { connectMongo } = require('./src/config/db');
const { connectRedis } = require('./src/config/redis');

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  await connectMongo();
  await connectRedis();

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
