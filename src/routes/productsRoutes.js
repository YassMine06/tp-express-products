const express = require('express');
const { productsCacheMiddleware } = require('../middlewares/cache');
const { seedProducts, getProducts } = require('../controllers/productsController');

const router = express.Router();

router.get('/seed/products', seedProducts);
router.post('/seed/products', seedProducts);

router.get('/products', productsCacheMiddleware, getProducts);

module.exports = router;
