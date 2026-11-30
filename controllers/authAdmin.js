
const Admin = require('../models/admin');
const AdminOtp = require('../models/adminOtp');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const sendEmail = require('../util/sendgrid');

const getConfiguredAdminEmail = () => {
    return String(process.env.ADMIN_EMAIL || '')
        .trim()
        .toLowerCase();
};

const isAuthorizedAdmin = admin => {
    const configuredEmail = getConfiguredAdminEmail();

    return Boolean(
        admin &&
        configuredEmail &&
        String(admin.email || '').trim().toLowerCase() === configuredEmail
    );
};

exports.getLogin = (req, res, next) => {
    return res.render('admin/login', {
        errorMessage: null,
        csrfToken: req.csrfToken()
    });
};

exports.postLogin = (req, res, next) => {
    const identifier = String(req.body.identifier || '')
        .trim()
        .toLowerCase();

    const password = String(req.body.password || '');

    if (!identifier || !password) {
        return res.status(400).render('admin/login', {
            errorMessage: 'Enter your email or username and password.',
            csrfToken: req.csrfToken()
        });
    }

    const configuredAdminEmail = getConfiguredAdminEmail();

    if (!configuredAdminEmail) {
        return next(new Error('ADMIN_EMAIL is not configured.'));
    }

    Admin.findOne({
        $or: [
            { email: identifier },
            { userName: identifier }
        ]
    })
        .then(admin => {
            if (!admin) {
                return res.status(401).render('admin/login', {
                    errorMessage: 'Invalid login credentials.',
                    csrfToken: req.csrfToken()
                });
            }

            return bcrypt.compare(password, admin.password)
                .then(isMatch => {
                    if (!isMatch || !isAuthorizedAdmin(admin)) {
                        return res.status(401).render('admin/login', {
                            errorMessage: 'Invalid login credentials.',
                            csrfToken: req.csrfToken()
                        });
                    }

                    const otp = crypto
                        .randomInt(100000, 1000000)
                        .toString();

                    const otpHash = crypto
                        .createHash('sha256')
                        .update(otp)
                        .digest('hex');

                    const now = new Date();

                    return AdminOtp.findOneAndUpdate(
                        { adminId: admin._id },
                        {
                            otpHash,
                            expiresAt: new Date(
                                now.getTime() + 5 * 60 * 1000
                            ),
                            attempts: 0,
                            lastSentAt: now
                        },
                        {
                            upsert: true,
                            returnDocument: 'after',
                            runValidators: true
                        }
                    )
                        .then(() => {
                            req.session.adminLoginId =
                                admin._id.toString();

                            return new Promise((resolve, reject) => {
                                req.session.save(err => {
                                    if (err) {
                                        return reject(err);
                                    }

                                    resolve();
                                });
                            });
                        })
                        .then(() => {
                            return sendEmail({
                                to: configuredAdminEmail,
                                subject: 'Admin Login Verification Code',
                                text: `Your admin login verification code is ${otp}. It expires in 5 minutes.`,
                                html: `
                                    <h2>Admin Login Verification</h2>
                                    <p>Your verification code is:</p>
                                    <h1>${otp}</h1>
                                    <p>This code expires in 5 minutes.</p>
                                `
                            });
                        })
                        .then(() => {
                            return res.redirect('/admin/verify-otp');
                        })
                        .catch(err => {
                            req.session.adminLoginId = null;

                            return AdminOtp.deleteOne({
                                adminId: admin._id
                            })
                                .catch(() => null)
                                .then(() => {
                                    throw err;
                                });
                        });
                });
        })
        .catch(err => next(err));
};

exports.getVerifyOtp = (req, res, next) => {
    if (!req.session.adminLoginId) {
        return res.redirect('/admin/login');
    }

    return res.render('admin/verify-otp', {
        errorMessage: null,
        csrfToken: req.csrfToken()
    });
};

exports.postVerifyOtp = (req, res, next) => {
    const enteredOtp = String(req.body.otp || '').trim();
    const adminId = req.session.adminLoginId;

    if (!adminId || !/^\d{6}$/.test(enteredOtp)) {
        return res.status(400).render('admin/verify-otp', {
            errorMessage: 'Enter a valid six-digit verification code.',
            csrfToken: req.csrfToken()
        });
    }

    AdminOtp.findOne({ adminId })
        .then(otpRecord => {
            if (!otpRecord) {
                req.session.adminLoginId = null;

                return res.status(401).render('admin/login', {
                    errorMessage: 'Your verification code is invalid. Please log in again.',
                    csrfToken: req.csrfToken()
                });
            }

            if (otpRecord.expiresAt <= new Date()) {
                return AdminOtp.deleteOne({ adminId })
                    .then(() => {
                        req.session.adminLoginId = null;

                        return res.status(401).render('admin/login', {
                            errorMessage: 'Your verification code has expired. Please log in again.',
                            csrfToken: req.csrfToken()
                        });
                    });
            }

            if (otpRecord.attempts >= 5) {
                return AdminOtp.deleteOne({ adminId })
                    .then(() => {
                        req.session.adminLoginId = null;

                        return res.status(429).render('admin/login', {
                            errorMessage: 'Too many incorrect attempts. Please log in again.',
                            csrfToken: req.csrfToken()
                        });
                    });
            }

            const enteredHash = crypto
                .createHash('sha256')
                .update(enteredOtp)
                .digest('hex');

            const isMatch = crypto.timingSafeEqual(
                Buffer.from(enteredHash, 'hex'),
                Buffer.from(otpRecord.otpHash, 'hex')
            );

            if (!isMatch) {
                return AdminOtp.updateOne(
                    { adminId },
                    { $inc: { attempts: 1 } }
                )
                    .then(() => {
                        return res.status(401).render(
                            'admin/verify-otp',
                            {
                                errorMessage: 'Incorrect verification code.',
                                csrfToken: req.csrfToken()
                            }
                        );
                    });
            }

            return Admin.findById(adminId)
                .then(admin => {
                    if (!isAuthorizedAdmin(admin)) {
                        req.session.adminLoginId = null;

                        return AdminOtp.deleteOne({ adminId })
                            .then(() => {
                                return res.redirect('/admin/login');
                            });
                    }

                    return AdminOtp.deleteOne({ adminId })
                        .then(() => {
                            req.session.regenerate(err => {
                                if (err) {
                                    return next(err);
                                }

                                req.session.adminId =
                                    admin._id.toString();

                                req.session.save(err => {
                                    if (err) {
                                        return next(err);
                                    }

                                    return res.redirect(
                                        '/admin/dashboard'
                                    );
                                });
                            });
                        });
                });
        })
        .catch(err => next(err));
};

exports.postResendOtp = (req, res, next) => {
    const adminId = req.session.adminLoginId;

    if (!adminId) {
        return res.redirect('/admin/login');
    }

    Admin.findById(adminId)
        .then(admin => {
            if (!isAuthorizedAdmin(admin)) {
                req.session.adminLoginId = null;

                return res.redirect('/admin/login');
            }

            return AdminOtp.findOne({ adminId })
                .then(otpRecord => {
                    const now = new Date();

                    if (!otpRecord) {
                        return res.redirect('/admin/login');
                    }

                    if (
                        otpRecord.lastSentAt &&
                        now.getTime() -
                        otpRecord.lastSentAt.getTime() < 60000
                    ) {
                        return res.status(429).render(
                            'admin/verify-otp',
                            {
                                errorMessage: 'Please wait 60 seconds before requesting another code.',
                                csrfToken: req.csrfToken()
                            }
                        );
                    }

                    const otp = crypto
                        .randomInt(100000, 1000000)
                        .toString();

                    const otpHash = crypto
                        .createHash('sha256')
                        .update(otp)
                        .digest('hex');

                    return AdminOtp.findOneAndUpdate(
                        { adminId },
                        {
                            otpHash,
                            expiresAt: new Date(
                                now.getTime() + 5 * 60 * 1000
                            ),
                            attempts: 0,
                            lastSentAt: now
                        },
                        {
                            returnDocument: 'after',
                            runValidators: true
                        }
                    )
                        .then(() => {
                            return sendEmail({
                                to: getConfiguredAdminEmail(),
                                subject: 'New Admin Login Verification Code',
                                text: `Your new verification code is ${otp}. It expires in 5 minutes.`,
                                html: `
                                    <h2>Admin Verification</h2>
                                    <p>Your new verification code is:</p>
                                    <h1>${otp}</h1>
                                    <p>It expires in 5 minutes.</p>
                                `
                            });
                        })
                        .then(() => {
                            return res.render('admin/verify-otp', {
                                errorMessage: 'A new verification code has been sent.',
                                csrfToken: req.csrfToken()
                            });
                        });
                });
        })
        .catch(err => next(err));
};

exports.getDashboard = (req, res, next) => {
    return res.render('admin/dashboard', {
        admin: req.admin,
        csrfToken: req.csrfToken()
    });
};

exports.postLogout = (req, res, next) => {
    req.session.destroy(err => {
        if (err) {
            return next(err);
        }

        res.clearCookie('connect.sid');
        return res.redirect('/admin/login');
    });
};
