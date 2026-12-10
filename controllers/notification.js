
const User = require('../models/user');
const { sendPushNotification } = require('../util/onesignal');

exports.createNotification = (userId, {
    type,
    title,
    message,
    link = ''
}) => {
    if (!userId || !type || !title || !message) {
        return Promise.reject(
            new Error('User ID, type, title and message are required.')
        );
    }

    if (!['account', 'product'].includes(type)) {
        return Promise.reject(
            new Error('Invalid notification type.')
        );
    }

    return User.findById(userId)
        .then(user => {
            if (!user) {
                throw new Error('Notification recipient not found.');
            }

            return user.addNotification({
                type,
                title,
                message,
                link,
                isRead: false
            }).then(() => {
                const savedNotification = user.notifications[0];

                return Promise.resolve(
                    sendPushNotification({
                        externalId: user._id.toString(),
                        title,
                        message,
                        data: {
                            url: link,
                            type
                        }
                    })
                )
                .catch(err => {
                    console.error('OneSignal notification failed:', err);
                })
                .then(() => savedNotification);
            });
        });
};


// Display all notifications
exports.getNotifications = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please sign in to view your notifications.');
        return res.redirect('/login');
    }

    User.findById(req.user._id)
        .then(user => {
            if (!user) {
                req.flash('error', 'User account not found.');
                return res.redirect('/login');
            }

            const notifications = user.notifications || [];

            const unreadCount = notifications.filter(notification => {
                return !notification.isRead;
            }).length;

            return res.render('shop/notification', {
                path: '/notification',
                pageTitle: 'Notifications',
                notifications,
                unreadCount,
                activeFilter: 'all'
            });
        })
        .catch(next);
};


// Mark one notification as read
exports.postMarkAsRead = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please sign in first.');
        return res.redirect('/login');
    }

    const notificationId = req.params.notificationId;

    User.findById(req.user._id)
        .then(user => {
            if (!user) {
                req.flash('error', 'User account not found.');
                return res.redirect('/login');
            }

            const notification = user.notifications.id(notificationId);

            if (!notification) {
                req.flash('error', 'Notification not found.');
                return res.redirect('/notification');
            }

            notification.isRead = true;

            return user.save();
        })
        .then(result => {
            if (result) {
                return res.redirect('/notification');
            }
        })
        .catch(next);
};


// Mark all notifications as read
exports.postMarkAllAsRead = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please sign in first.');
        return res.redirect('/login');
    }

    User.findById(req.user._id)
        .then(user => {
            if (!user) {
                req.flash('error', 'User account not found.');
                return res.redirect('/login');
            }

            user.notifications.forEach(notification => {
                notification.isRead = true;
            });

            return user.save();
        })
        .then(result => {
            if (result) {
                return res.redirect('/notification');
            }
        })
        .catch(next);
};
