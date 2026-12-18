const express = require('express');
const productsRoutes = require('./routes/productsRoutes');

const app = express();
app.use(express.json());
app.use(productsRoutes);

module.exports = app;
