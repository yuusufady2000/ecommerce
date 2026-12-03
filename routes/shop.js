const express = require('express');
const router = express.Router();

const shopController = require('../controllers/shop');

const isSeller = require('../middleware/becomeSeller');

router.get('/', shopController.getIndex);
router.get('/products', shopController.getProducts);
router.get('/my-product', shopController.getMyProduct);
router.get('/profile', shopController.getProfile);
router.get('/add-product',isSeller,shopController.getAddProduct);

module.exports = router;