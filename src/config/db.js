const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'tp_express';

let productsCollection;

async function connectMongo() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  const db = client.db(DB_NAME);
  productsCollection = db.collection('products');
  await productsCollection.createIndex({ id: 1 }, { unique: true });
  return productsCollection;
}

function getProductsCollection() {
  return productsCollection;
}

module.exports = { connectMongo, getProductsCollection };
