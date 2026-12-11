const express = require('express');
const router = express.Router();

const shopController = require('../controllers/shop');

const isAuth = require('../middleware/auth');
const isSeller = require('../middleware/becomeSeller');
const checkBecomeSeller = require('../middleware/check-become');

router.get('/', shopController.getIndex);
router.get('/products', shopController.getProducts);
router.get('/my-product', isAuth,isSeller, shopController.getMyProducts);
router.get('/profile', isAuth, shopController.getProfile);
router.get('/add-product',isAuth,isSeller, shopController.getAddProduct);
router.get('/detail/:productId', isAuth, shopController.getProductDetails);
router.post('/cart', isAuth, shopController.postAddToCart);
router.get('/cart', isAuth, shopController.getCart);
router.post('/cart-delete',isAuth, shopController.cartDelete);


module.exports = router;