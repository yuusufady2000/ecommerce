const express = require('express');
const router = express.Router();

const shopController = require('../controllers/shop');

const isAuth = require('../middleware/auth');
const isSeller = require('../middleware/becomeSeller');
const isApproved = require('../middleware/isApprovedSeller');

router.get('/', shopController.getIndex);
router.get('/products', shopController.getProducts);
router.get('/my-product', isAuth,isApproved, shopController.getMyProducts);
router.get('/profile', isAuth, shopController.getProfile);
router.get('/add-product',isAuth,isApproved, shopController.getAddProduct);
router.get('/detail/:productId', shopController.getProductDetails);
router.post('/cart', isAuth, shopController.postAddToCart);
router.get('/cart', isAuth, shopController.getCart);
router.post('/cart-delete',isAuth, shopController.cartDelete);
router.post('/checkout', isAuth, shopController.postCheckout);
router.get('/checkout', isAuth, shopController.getCheckout);
router.get('/personal-information', isAuth, shopController.getPersonalInformation);

// router.get('/profile/edit', isAuth, shopController.getEditPersonalInformation);

// router.post('/profile/edit', isAuth, shopController.postEditPersonalInformation);



module.exports = router;