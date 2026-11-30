
const express = require('express');
const router = express.Router();

const adminController = require('../controllers/authAdmin');
const adminAuth = require('../middleware/admin-auth');

router.get('/admin/login', adminController.getLogin);

router.post('/admin/login', adminController.postLogin);

router.get('/admin/verify-otp', adminController.getVerifyOtp);

router.post('/admin/verify-otp', adminController.postVerifyOtp);

router.post('/admin/resend-otp', adminController.postResendOtp);

router.get(
    '/admin/dashboard',
    adminAuth.isAdmin,
    adminController.getDashboard
);
router.post('/admin/logout', adminAuth.isAdmin, adminController.postLogout);
module.exports = router;
