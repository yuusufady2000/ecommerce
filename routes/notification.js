
const express = require('express');
const router = express.Router();

const notificationController = require('../controllers/notification');

const isAuth = require('../middleware/auth');

// Display all notifications
router.get(
    '/all',
    isAuth,
    notificationController.getNotifications
);

// Mark one notification as read
router.post(
    '/:notificationId/read',
    isAuth,
    notificationController.postMarkAsRead
);

// Mark all notifications as read
router.post(
    '/mark-all-read',
    isAuth,
    notificationController.postMarkAllAsRead
);

module.exports = router;
