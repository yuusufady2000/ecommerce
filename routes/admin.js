
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');

const adminController = require('../controllers/admin');

const isAuth = require('../middleware/auth');
const isSeller = require('../middleware/becomeSeller');
const isApproved = require('../middleware/isApprovedSeller');
const Auth = require('../middleware/admin-auth');

router.post(
    '/add-product',
    isAuth,
    isApproved,
    adminController.postAddProduct
);

router.get(
    '/product/:productId',
    Auth.isAdmin,
    adminController.getProductDetails
);

router.delete(
    '/delete-product',
    isAuth,
    isApproved,
    adminController.postDeleteProduct
);

router.post( '/edit-product/:productId', isAuth, isApproved, adminController.postEditProduct);

router.get('/edit-product/:productId', isAuth, isApproved, adminController.getEditProduct);

router.get(
    '/sellerApplication',
    Auth.isAdmin,
    adminController.getSellerApplication
);

router.get(
    '/sellerApplication/:id',
    Auth.isAdmin,
    adminController.getSellerApplicationDetails
);

router.post(
    '/sellerApplication/:id/approve',
    Auth.isAdmin,
    adminController.postApproveBecomeSeller
);

router.post(
    '/sellerApplication/:id/reject',
   Auth.isAdmin,
    adminController.postRejectBecomeSeller
);

router.post(
    '/sellerApplication/:id/suspend',
    Auth.isAdmin,
    adminController.suspendSeller
);

router.post(
    '/sellerApplication/:id/reinstate',
    Auth.isAdmin,
    adminController.reinstateSeller
);

router.post(
    '/become-seller',
    isAuth,
    isSeller,
    [
        body('name')
            .trim()
            .notEmpty()
            .withMessage('Please enter your full name'),

        body('email')
            .trim()
            .isEmail()
            .withMessage('Please enter a valid email')
            .normalizeEmail(),

        body('phoneNumber')
            .trim()
            .customSanitizer(value => {
                let phone = String(value).replace(/[\s-]/g, '');

                if (phone.startsWith('+234')) {
                    phone = '0' + phone.slice(4);
                } else if (phone.startsWith('234')) {
                    phone = '0' + phone.slice(3);
                }

                return phone;
            })
            .isLength({ min: 11, max: 11 })
            .withMessage('Phone number must be 11 digits')
            .bail()
            .matches(/^0[789][01]\d{8}$/)
            .withMessage('Enter a valid Nigerian phone number'),

        body('shopName')
            .trim()
            .notEmpty()
            .withMessage('Please enter your shop name'),

        body('category')
            .trim()
            .notEmpty()
            .withMessage('Please select a category'),

        body('address')
            .trim()
            .notEmpty()
            .withMessage('Please enter your address'),

        body('city')
            .trim()
            .notEmpty()
            .withMessage('Please enter your city'),

        body('country')
            .trim()
            .notEmpty()
            .withMessage('Please enter your country')
    ],
    adminController.postBecomeSeller
);


router.get(
    '/edit-seller',
    isAuth,
    adminController.getEditSeller
);

router.post(
    '/edit-seller',
    isAuth,
    adminController.postEditRejectSeller
);


router.get(
    '/become-seller',
    isAuth,
    isSeller,
    adminController.getBecomeSeller
);

module.exports = router;
