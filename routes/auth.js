const { check,body } = require('express-validator');
const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth');
const User = require('../models/user');

router.post(
    '/signup',

    body('email')
        .trim()
        .normalizeEmail()
        .isEmail()
        .withMessage('Please enter a valid email')
        .bail()
        .custom(async value => {
            const existingUser = await User.findOne({ email: value })
                .select('_id')
                .lean();

            if (existingUser) {
                throw new Error('Email already registered, please use another email');
            }

            return true;
        }),

    body('userName')
        .trim()
        .customSanitizer(value =>
            String(value).toLowerCase().replace(/\s+/g, '')
        )
        .isLength({ min: 3, max: 20 })
        .withMessage('Username must be between 3 and 20 characters')
        .bail()
        .matches(/^[a-z0-9_]+$/)
        .withMessage('Username can only contain letters, numbers and underscores')
        .bail()
        .custom(async value => {
            const existingUser = await User.findOne({
                userName: value
            })
                .select('_id')
                .lean();

            if (existingUser) {
                throw new Error('Username already registered, please use another');
            }

            return true;
        }),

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
        .withMessage('Enter a valid Nigerian phone number')
        .bail()
        .custom(async value => {
            const existingUser = await User.findOne({
                phoneNumber: value
            })
                .select('_id')
                .lean();

            if (existingUser) {
                throw new Error('Phone number already registered, please use another');
            }

            return true;
        }),

   body('password')
    .isString()
    .withMessage('Password must be valid text.')
    .bail()
    .matches(/^(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9]{8,128}$/)
    .withMessage('Password must be at least 8 characters and contain both letters and numbers.'),

body('confirmPassword')
    .isString()
    .withMessage('Confirm password must be valid text.')
    .bail()
    .custom((value, { req }) => {
        if (value !== req.body.password) {
            throw new Error('Passwords do not match');
        }

        return true;
    }),

    authController.postSignup
);

router.get('/signup', authController.getSignup);
router.post('/login',
  body('identifier')
    .trim()
    .notEmpty()
    .withMessage('Please enter your email or username')
    .bail()
    .custom(value => {
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

        // Accept the username format used in your database
        const isUsername = /^[a-zA-Z0-9_]{1,30}$/.test(value);

        if (!isEmail && !isUsername) {
            throw new Error('Please enter a valid email or username');
        }

        return true;
    }),
body('password')
    .isString()
    .withMessage('Password must be valid text.')
    .bail()
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters.')
    .bail()
    .matches(/[A-Za-z]/)
    .withMessage('Password must contain at least one letter.')
    .bail()
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number.'),
authController.postLogin);
router.get('/login', authController.getLogin);
router.get('/complete', authController.getComplete);
router.post('/otp', authController.postSendOtp);
router.post('/verify-otp', authController.verifyOtp);
router.post('/logout', authController.postLogout);
router.post('/forgot-password',  body('email')
    .trim()
    .notEmpty()
    .withMessage('Please enter your email ')
    .bail()
    .custom(value => {
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

        if (!isEmail) {
            throw new Error('Please enter a valid email ');
        }

        return true;
    }), authController.postForgotPassword);

router.get('/forgot-password', authController.getReset);

router.get('/forgot-password/:token', authController.getPassword);

router.post('/password', authController.postResetPassword);

module.exports = router;