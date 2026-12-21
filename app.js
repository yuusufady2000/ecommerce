require('./instrument');
require('dotenv').config();

console.log('OneSignal App ID loaded:', !!process.env.ONESIGNAL_APP_ID);
console.log('OneSignal API Key loaded:', !!process.env.ONESIGNAL_REST_API_KEY);

const express = require('express');
const app = express();
const mongoose = require('mongoose');
const PORT = process.env.PORT || 4000;
const MONGODB_URL = process.env.MONGODB_URL;
const path = require('path');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const cookieParser = require('cookie-parser');
const { csrfSync } = require('csrf-sync');
const flash = require('connect-flash');
const User = require('./models/user');
const multer = require('multer');
const Sentry = require('@sentry/node');

const authController = require('./routes/auth');
const shopRoutes = require('./routes/shop');
const adminAuth = require('./routes/authAdmin');
const adminRoutes = require('./routes/admin');
const notificationRoutes = require('./routes/notification');
const errorController = require('./controllers/error');

const fileStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'images');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now().toString() + '-' + file.originalname);
    }
});

const fileFilter = (req, file, cb) => {
    if (
        file.mimetype === 'image/png' ||
        file.mimetype === 'image/jpg' ||
        file.mimetype === 'image/jpeg'
    ) {
        cb(null, true);
    } else {
        cb(null, false);
    }
};

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));


app.use(
    multer({
        dest: 'images',
        storage: fileStorage,
        fileFilter: fileFilter
    }).single('image')
);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/images',express.static(path.join(__dirname, 'images')));
app.use(cookieParser());

const store = MongoStore.create({
    mongoUrl: MONGODB_URL,
    collectionName: 'sessions',
    ttl: 5 * 60 * 60,
    autoRemove: 'native'
});

app.use(session({
    name: 'zeal.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store,
    rolling: true,
    proxy: true,
    cookie: {
        maxAge: 5 * 60 * 60 * 1000,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/'
    }
}));

app.use(flash());

const {
    generateToken,
    csrfSynchronisedProtection
} = csrfSync({
    getTokenFromRequest: req => {
        console.log('========== CSRF DEBUG ==========');
        console.log('REQUEST METHOD:', req.method);
        console.log('CONTENT TYPE:', req.headers['content-type']);
        console.log('BODY CSRF TOKEN EXISTS:', !!req.body?._csrf);
        console.log('BODY FIELDS:', Object.keys(req.body || {}));
        console.log('HEADER CSRF TOKEN EXISTS:', !!req.headers['x-csrf-token']);

        if (
            req.is('application/x-www-form-urlencoded') ||
            req.is('multipart/form-data')
        ) {
            return req.body?._csrf;
        }

        return req.headers['x-csrf-token'];
    },
    ignoredMethods: ['GET', 'HEAD', 'OPTIONS']
});

app.use(csrfSynchronisedProtection);

app.use((req, res, next) => {
    if (!req.session.isLoggedIn) {
        return next();
    }

    const userId = req.session.userId || req.session.user?._id;

    if (!userId) {
        return req.session.destroy(err => {
            if (err) return next(err);

            res.clearCookie('zeal.sid', {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/'
            });

            return next();
        });
    }

    User.findById(userId)
        .then(user => {
            if (!user) {
                return req.session.destroy(err => {
                    if (err) return next(err);

                    res.clearCookie('zeal.sid', {
                        httpOnly: true,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: 'lax',
                        path: '/'
                    });

                    return next();
                });
            }

            if (user.activeSessionId !== req.sessionID) {
                req.flash(
                    'error',
                    'Your account was logged in on another device or browser. Please log in again. If this was not you, please contact support and change your password immediately.'
                );

                return req.session.destroy(err => {
                    if (err) return next(err);

                    res.clearCookie('zeal.sid', {
                        httpOnly: true,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: 'lax',
                        path: '/'
                    });

                    return res.redirect('/login');
                });
            }

            req.user = user;
            next();
        })
        .catch(next);
});

app.use((req, res, next) => {
    res.locals.csrfToken = generateToken(req);
    res.locals.isAuthenticated = !!req.user;

    res.locals.isSeller = !!(
        req.user &&
        req.user.sellerStatus === 'approved'
    );

    res.locals.sellerStatus = req.user
        ? req.user.sellerStatus
        : null;

    res.locals.user = req.user || null;

    res.locals.oneSignalUserId = req.user
        ? req.user._id.toString()
        : null;

    const notifications = req.user && Array.isArray(req.user.notifications)
        ? req.user.notifications
        : [];

    res.locals.notifications = notifications;

    res.locals.notificationLength = notifications.filter(
        notification => notification && !notification.isRead
    ).length;

    next();
});


app.use(authController);
app.use(shopRoutes);
app.use(adminAuth);
app.use(adminRoutes);
app.use(notificationRoutes);

// Temporary Sentry test route
app.get('/sentry-test', (req, res, next) => {
    next(new Error('Testing Sentry in Zeal Marketplace'));
});

// Sentry error handler
Sentry.setupExpressErrorHandler(app);

// Your existing error handlers
app.use('/500', errorController.get500);
app.use(errorController.get404);

app.use((error, req, res, next) => {
    console.error('========== EXPRESS ERROR ==========');
    console.error('MESSAGE:', error.message);
    console.error('NAME:', error.name);
    console.error('STACK:', error.stack);

    if (res.headersSent) {
        return next(error);
    }

    if (req.path === '/500') {
        return res.status(500).send('An internal server error occurred.');
    }

    return res.redirect('/500');
});


mongoose.connect(MONGODB_URL)
    .then(() => {
        console.log('MongoDB connected');

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch(err => {
        console.error('MongoDB connection error:', err);
        process.exit(1);
    });
