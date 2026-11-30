const express = require('express');
const router = express.Router();

const shopController = require('../controllers/shop');

const isSeller = require('../middleware/becomeSeller');

router.get('/index', shopController.getIndex);
router.get('/add-product',isSeller,shopController.getAddProduct);

module.exports = router;