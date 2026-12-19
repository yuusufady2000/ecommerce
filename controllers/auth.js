
const bcrypt = require('bcryptjs');
const User = require('../models/user');
const EmailOtp = require('../models/emailOtp');
const { validationResult } = require('express-validator');
const sendEmail = require('../util/sendgrid');
const crypto = require('crypto');
const {sendPushNotification} = require('../util/onesignal');
const notificationController = require('./notification');

const createSellerNotification = async (userId, notification) => {
    try {
        return await notificationController.createNotification(userId, notification);
    } catch (error) {
        console.error('Notification creation failed:', error);
        throw error;
    }
};


exports.getSignup = (req, res, next) => {
    res.render('auth/signup', {
        pageTitle: 'Signup',
        path: '/signup',
        errorMessage: req.flash('error')[0],
        successMessage: req.flash('success')[0],
        oldInput: {},
    });
};

exports.getLogin = (req, res, next) => {
    if (req.session.isLoggedIn) {
        req.flash('error', 'You are already logged in. Please log out before logging into another account.');
        return res.redirect('/');
    }

    const errorMessages = req.flash('error');

    res.render('auth/login', {
        pageTitle: 'Login',
        path: '/login',
        errorMessage: errorMessages.length ? errorMessages[0] : null,
        oldInput: {
            identifier: '',
            password: ''
        }
    });
};



exports.postLogin = async (req, res, next) => {
    if (req.session.isLoggedIn) {
        req.flash(
            'error',
            'You are already logged in. Please log out before logging into another account.'
        );
        return res.redirect('/');
    }

    const identifier = String(
        req.body.identifier || req.body.email || req.body.userName || ''
    ).trim();

    const password = req.body.password;
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(422).render('auth/login', {
            path: '/login',
            pageTitle: 'Login',
            errorMessage: errors.array()[0].msg,
            oldInput: { identifier }
        });
    }

    try {
        const user = await User.findOne({
            $or: [
                { email: identifier.toLowerCase() },
                { userName: identifier.toLowerCase() }
            ]
        });

        if (!user) {
            return res.status(422).render('auth/login', {
                path: '/login',
                pageTitle: 'Login',
                errorMessage: 'Invalid email/username or password.',
                oldInput: { identifier }
            });
        }

        const doMatch = await bcrypt.compare(password, user.password);

        if (!doMatch) {
            try {
                await sendEmail({
                    to: user.email,
                    subject: 'Unsuccessful Login Attempt – Zeal Inc',
                    text: 'An unsuccessful login attempt was made on your Zeal Inc account. An incorrect password was entered. If you do not recognize this activity, change your password immediately and contact our support team.',
                    html: `
                        <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:25px;color:#333;line-height:1.6;">
                            <h2 style="color:#222;">Unsuccessful Login Attempt</h2>

                            <p>Hello,</p>

                            <p>We detected an unsuccessful login attempt on your <strong>Zeal Inc</strong> account.</p>

                            <p>An incorrect password was entered during this attempt.</p>

                            <p>If this was you, no further action is required.</p>

                            <p>If you do not recognize this activity, we recommend that you:</p>

                            <ul>
                                <li>Change your password immediately.</li>
                                <li>Contact our support team if you need assistance.</li>
                            </ul>

                            <p>Your account security is important to us.</p>

                            <p>Thank you for using Zeal Inc.</p>

                            <p style="font-size:12px;color:#777;margin-top:25px;">
                                This is an automated security notification. Please do not reply to this email.
                            </p>
                        </div>
                    `
                });
            } catch (emailError) {
                console.error('Failed login email error:', emailError);
            }

            return res.status(422).render('auth/login', {
                path: '/login',
                pageTitle: 'Login',
                errorMessage: 'Invalid email/username or password.',
                oldInput: { identifier }
            });
        }

        await new Promise((resolve, reject) => {
            req.session.regenerate(err => {
                if (err) return reject(err);
                resolve();
            });
        });

        req.session.isLoggedIn = true;
        req.session.userId = user._id.toString();
        req.session.user = user;

        await new Promise((resolve, reject) => {
            req.session.save(err => {
                if (err) return reject(err);
                resolve();
            });
        });

        user.activeSessionId = req.sessionID;
        await user.save();

        try {
            await sendPushNotification({
                externalId: user._id.toString(),
                title: 'Login Notification',
                message: 'A new login to your Zeal Inc account was successful. If this was not you, change your password immediately and contact support.'
            });
        } catch (err) {
            console.error('Push notification error:', err);
        }

        try {
            await sendEmail({
                to: user.email,
                subject: 'New Login to Your Zeal Inc Account',
                text: 'A new login to your Zeal Inc account was detected. If this was you, no action is required. If you do not recognize this activity, please change your password immediately and contact our support team.',
                html: `
                    <div style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:25px;color:#333;line-height:1.6;">
                        <h2 style="color:#222;">New Login Detected</h2>

                        <p>Hello,</p>

                        <p>A new login to your <strong>Zeal Inc</strong> account was detected.</p>

                        <p>If this was you, no further action is required.</p>

                        <p>If you do not recognize this activity, we recommend that you:</p>

                        <ul>
                            <li>Change your password immediately.</li>
                            <li>Contact our support team for assistance.</li>
                        </ul>

                        <p>Your account security is important to us.</p>

                        <p>Thank you for using Zeal Inc.</p>

                        <p style="font-size:12px;color:#777;margin-top:25px;">
                            This is an automated security notification. Please do not reply to this email.
                        </p>
                    </div>
                `
            });
        } catch (emailError) {
            console.error('Login email error:', emailError);
        }

        try {
            await notificationController.createNotification(
                user._id.toString(),
                {
                    type: 'account',
                    title: 'Login Notification',
                    message: `You logged in to your account on ${new Date().toLocaleString('en-NG')}. If this was not you, please change your password immediately or contact support.`,
                    link: '/notification'
                }
            );
        } catch (notificationError) {
            console.error('Login notification error:', notificationError);
        }

        return res.redirect('/');

    } catch (err) {
        next(err);
    }
};



exports.postSignup = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(422).render('auth/signup', {
            pageTitle: 'Signup',
            path: '/signup',
            errorMessage: errors.array()[0].msg,
            successMessage: null,
            oldInput: req.body
        });
    }

    const name = String(req.body.name || '')
    .trim()
    .replace(/\s+/g, ' ');
    const userName = String(req.body.userName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phoneNumber = String(req.body.phoneNumber || '').trim();
    const password = String(req.body.password || '');

    User.findOne({
        $or: [
            { email },
            { userName },
            { phoneNumber }
        ]
    })
        .then(existingUser => {

            return bcrypt.hash(password, 12)
                .then(hashedPassword => {
                    req.session.pendingSignup = {
                        name,
                        userName,
                        email,
                        phoneNumber,
                        password: hashedPassword
                    };

                    req.session.save(err => {
                        if (err) return next(err);
                        res.redirect('/complete');
                    });
                });
        })
        .catch(err => next(err));
};

exports.getComplete = (req, res, next) => {
    if (!req.session.pendingSignup || !req.session.pendingSignup.email) {
        req.flash('error', 'Please complete the signup form first.');
        return res.redirect('/signup');
    }

    res.render('auth/complete-signup', {
        pageTitle: 'Complete Registration',
        path: '/complete',
        errorMessage: req.flash('error')[0],
        successMessage: req.flash('success')[0],
    });
};

exports.postSendOtp = (req, res, next) => {
    if (!req.session.pendingSignup || !req.session.pendingSignup.email) {
        req.flash('error', 'Your signup session has expired. Please sign up again.');
        return res.redirect('/signup');
    }

    const email = req.session.pendingSignup.email;
    const now = new Date();
    const hashEmail = crypto.createHash('sha256').update(email).digest('hex');
    const visiblePart = email.substring(0, 3) + '****' + email.substring(email.indexOf('@'));

    EmailOtp.findOne({ email })
        .then(otpRecord => {
            if (otpRecord && otpRecord.lastSentAt) {
                const elapsed = now.getTime() - new Date(otpRecord.lastSentAt).getTime();

                if (elapsed < 60000) {
                    const remaining = Math.ceil((60000 - elapsed) / 1000);

                    req.flash('error', `Please wait ${remaining} seconds before requesting another code.`);
                    return res.redirect('/complete');
                }
            }

            if (
                otpRecord &&
                otpRecord.sendBlockedUntil &&
                new Date(otpRecord.sendBlockedUntil) > now
            ) {
                req.flash('error', 'Too many verification requests. Please try again later.');
                return res.redirect('/complete');
            }

            let sendAttempts = otpRecord ? (otpRecord.sendAttempts || 0) : 0;
            let windowStartedAt = otpRecord ? otpRecord.sendWindowStartedAt : null;

            if (!windowStartedAt || now.getTime() - new Date(windowStartedAt).getTime() >= 600000) {
                sendAttempts = 0;
                windowStartedAt = now;
            }

            if (sendAttempts >= 5) {
                if (!otpRecord) {
                    req.flash('error', 'Too many verification requests. Please try again later.');
                    return res.redirect('/complete');
                }

                otpRecord.sendBlockedUntil = new Date(now.getTime() + 600000);

                return otpRecord.save()
                    .then(() => {
                        req.flash('error', 'Too many verification requests. Please try again in 10 minutes.');
                        res.redirect('/complete');
                    });
            }

            const otp = crypto.randomInt(100000, 1000000).toString();
            const otpHash = crypto.createHash('sha256').update(otp).digest('hex');

            return sendEmail({
                to: email,
                subject: 'Email Verification Code',
                text: `Your verification code.`,
                html: `
                   
<div style="margin:0;padding:40px 15px;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e8eaf0;">

        <div style="background:#111827;padding:28px 30px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:26px;font-weight:700;letter-spacing:1px;">
                ZEAL Inc
            </h1>
            <p style="margin:8px 0 0;color:#cbd5e1;font-size:13px;">
                Secure. Simple. Reliable.
            </p>
        </div>

        <div style="padding:35px 30px;text-align:center;">
            <h2 style="margin:0 0 15px;color:#111827;font-size:22px;">
                Verify Your Email Address
            </h2>

            <p style="margin:0 0 25px;color:#64748b;font-size:14px;line-height:1.7;">
                Thank you for choosing Zeal Inc. To complete your registration, please use the verification code below.
            </p>

            <div style="background:#f1f5f9;border:1px dashed #cbd5e1;border-radius:8px;padding:22px 15px;margin-bottom:25px;">
                <p style="margin:0 0 10px;color:#64748b;font-size:12px;text-transform:uppercase;letter-spacing:1.5px;">
                    Your verification code
                </p>

                <h1 style="margin:0;color:#111827;font-size:34px;letter-spacing:8px;font-weight:700;">
                    ${otp}
                </h1>
            </div>

            <p style="margin:0;color:#64748b;font-size:13px;line-height:1.7;">
                This code will expire in <strong style="color:#111827;">1 minutes</strong>.
                Please do not share this code with anyone.
            </p>

            <div style="height:1px;background:#e5e7eb;margin:30px 0;"></div>

            <p style="margin:0;color:#64748b;font-size:13px;line-height:1.7;">
                If you did not request this verification code, you can safely ignore this email.
            </p>
        </div>

        <div style="background:#f8fafc;padding:22px 25px;text-align:center;border-top:1px solid #e8eaf0;">
            <p style="margin:0 0 8px;color:#64748b;font-size:12px;">
                © ${new Date().getFullYear()} Zeal Inc. All rights reserved.
            </p>
            <p style="margin:0;color:#94a3b8;font-size:11px;">
                This is an automated email. Please do not reply.
            </p>
        </div>

    </div>
</div>

                `
            })
                .then(() => {
                    if (!otpRecord) {
                        otpRecord = new EmailOtp({
                            email,
                            otpHash,
                            expiresAt: new Date(now.getTime() + 600000),
                            attempts: 0,
                            lastSentAt: now,
                            sendAttempts: 1,
                            sendWindowStartedAt: windowStartedAt
                        });
                    } else {
                        otpRecord.otpHash = otpHash;
                        otpRecord.expiresAt = new Date(now.getTime() + 600000);
                        otpRecord.attempts = 0;
                        otpRecord.lastSentAt = now;
                        otpRecord.sendAttempts = sendAttempts + 1;
                        otpRecord.sendWindowStartedAt = windowStartedAt;
                        otpRecord.verifiedUntil = null;
                        otpRecord.verifyBlockedUntil = null;
                    }

                    return otpRecord.save();
                })
                .then(() => {
                    req.flash('success', `A verification code has been sent to ${visiblePart}.`);
                    res.redirect('/complete');
                });
        })
        .catch(err => {
            console.error('OTP sending error:', err);
            req.flash('error', 'Unable to send verification code. Please try again.');
            res.redirect('/complete');
        });
};

exports.verifyOtp = (req, res, next) => {
    if (!req.session.pendingSignup || !req.session.pendingSignup.email) {
        return res.status(401).json({
            success: false,
            message: 'Your signup session has expired. Please sign up again.'
        });
    }

    const email = req.session.pendingSignup.email;
    const otp = String(req.body.otp || '').trim();

    if (!/^\d{6}$/.test(otp)) {
        return res.status(400).json({
            success: false,
            message: 'Enter a valid 6-digit verification code.'
        });
    }

    EmailOtp.findOne({ email })
        .then(otpRecord => {
            if (!otpRecord) {
                return res.status(400).json({
                    success: false,
                    message: 'No verification code was found. Please request a new code.'
                });
            }

            const now = new Date();

            if (
                otpRecord.verifyBlockedUntil &&
                new Date(otpRecord.verifyBlockedUntil) > now
            ) {
                return res.status(429).json({
                    success: false,
                    message: 'Too many incorrect attempts. Please try again later.'
                });
            }

            if (new Date(otpRecord.expiresAt) < now) {
                return res.status(400).json({
                    success: false,
                    message: 'Your verification code has expired. Please request another one.'
                });
            }

            const submittedHash = crypto.createHash('sha256').update(otp).digest('hex');

            if (submittedHash !== otpRecord.otpHash) {
                otpRecord.attempts = (otpRecord.attempts || 0) + 1;

                if (otpRecord.attempts >= 5) {
                    otpRecord.verifyBlockedUntil = new Date(now.getTime() + 600000);
                }

                return otpRecord.save()
                    .then(() => {
                        res.status(400).json({
                            success: false,
                            message: otpRecord.attempts >= 5
                                ? 'Too many incorrect attempts. Please try again in 10 minutes.'
                                : 'Incorrect verification code.'
                        });
                    });
            }

            const pendingSignup = req.session.pendingSignup;

            return User.findOne({
                $or: [
                    { email: pendingSignup.email },
                    { userName: pendingSignup.userName },
                    { phoneNumber: pendingSignup.phoneNumber }
                ]
            })
                .then(existingUser => {
                    if (existingUser) {
                        return res.status(409).json({
                            success: false,
                            message: 'Email, username or phone number is already registered.'
                        });
                    }

                    const user = new User({
                        name: pendingSignup.name,
                        userName: pendingSignup.userName,
                        email: pendingSignup.email,
                        phoneNumber: pendingSignup.phoneNumber,
                        password: pendingSignup.password
                    });

                    return user.save()
                        .then(() => EmailOtp.deleteOne({ email }))
                        .then(() => {
                            delete req.session.pendingSignup;

                            req.session.save(err => {
                                if (err) return next(err);

                                res.json({
                                    success: true,
                                    message: 'Your email has been verified and your account has been created.',
                                    redirect: '/login'
                                });
                            });
                        });
                });
        })
        .catch(err => {
            console.error('OTP verification error:', err);

            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    message: 'Something went wrong while verifying your code.'
                });
            }
        });
};

exports.postLogout = (req, res, next) => {
    req.session.destroy(err => {
        if (err) return next(err);

        res.clearCookie('zeal.sid', {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            path: '/'
        });

        res.redirect('/login');
    });
};


exports.getReset = (req,res,next) => {
     const errorMessages = req.flash('error');
    const successMessages = req.flash('success');

      res.render('auth/password', {
    path:'/password',
    pageTitle:'Reset Password',
     errorMessage: errorMessages.length ? errorMessages[0] : null,
        successMessage: successMessages.length ? successMessages[0] : null,
  })
}

exports.postForgotPassword = (req, res, next) => {
    const email = typeof req.body.email === 'string'
        ? req.body.email.trim().toLowerCase()
        : '';

    if (!email) {
        req.flash('error', 'Please enter your email address.');
        return res.redirect('/password');
    }

    crypto.randomBytes(32, (err, buffer) => {
                if (err) return next(err);

                const token = buffer.toString('hex');
                const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
                const resetUrl = `${req.protocol}://${req.get('host')}/reset/${token}`;

                User.findOne({ email })
            .then(user => {
                if (!user) {
                                        req.flash('error', 'Email account not found in our breach data.');
                                        res.redirect('/forgot-password');
                    return null;
                }

             user.resetToken = token;
               user.resetExpire = Date.now() + 36000;
                  return user.save()
                    .then(() => sendMail({
                    to: email,
                    from: process.env.SENDGRID_EMAIL,
                    subject: 'Zeal Inc Password Reset',
                    text: `Use this link to reset your password: ${resetUrl}. This link expires in three minutes.`,
                    html: `
                        <h2>Password Reset</h2>
                        <p>Click the link below to reset your password:</p>
                        <a href="https://vtu-app-1-lw64.onrender.com/forgot-password/${token}">Reset Password</a>
                        <p>This link expires in three minutes.</p>
                        <p>If you didnt request for it, ignore it or change your password in settings, or contact support</p>
                    `
                }).then(() => {
                    req.flash('success', 'A password reset link has been sent to your email.');
                    res.redirect('/login');
                }));
            })
            .catch(err => {console.log(err)});
    });
};

exports.getPassword = (req, res, next) => {
 const errorMessages = req.flash('error');
    const successMessages = req.flash('success');
const token = req.params.token;
  User.findOne({resetToken: token, resetExpire: {$gt: Date.now()}})
  .then(user => {
      res.render('auth/forgot-password', {
    path:'/forgot-password',
    pageTitle:'Password reset',
    userId: user._id.toString(),
    passwordToken:token,
     errorMessage: errorMessages.length ? errorMessages[0] : null,
    successMessage: successMessages.length ? successMessages[0] : null,
  })
  })
  .catch(err => {
    console.log(err)
  })

    // const token = req.params.token;
    // const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    // User.findOne({
    //     resetToken: tokenHash,
    //     resetExpire: { $gt: Date.now() }
    // })
    //     .then(user => {
    //         if (!user) {
    //             req.flash('error', 'This password reset link is invalid or has expired.');
    //             return res.redirect('/login');
    //         }

    //         res.render('auth/reset-password', {
    //             path: '/reset',
    //             pageTitle: 'Reset Password',
    //             userId: user._id.toString(),
    //             passwordToken: token
    //         });
    //     })
    //     .catch(next);
};

exports.postResetPassword = (req, res, next) => {
    const newPassword = req.body.password;
    const confirmPassword = req.body.confirmPassword;
    const passwordToken = req.body.passwordToken;
    const userId = req.body.userId;

    let resetUser;

    if (
        typeof newPassword !== 'string' ||
        typeof confirmPassword !== 'string' ||
        newPassword !== confirmPassword
    ) {
        req.flash('error', 'Passwords do not match.');
        return res.redirect(`/forgot-password/${token}`);
    }

    if (newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) {
        req.flash('error', 'Password must be at least 8 characters .');
        return res.redirect(`/forgot-password/${token}`);
    }
    User.findOne({
        _id: userId,
        resetToken: passwordToken,
        resetExpire: { $gt: Date.now() }
    })
     .then(user => {
            if (!user) {
                req.flash('error', 'This password reset link is invalid or has expired.');
                return null;
            }
                 resetUser = user;
              return bcrypt.hash(newPassword, 12)
            })
             .then(hashedPassword => {
                if(!resetUser){
                    return null;
                }
                    resetUser.password = hashedPassword;
                    resetUser.resetToken = undefined;
                    resetUser.resetExpire = undefined;

                    return resetUser.save();
                })     
        .then(result => {
            if (result) {
                  req.flash('success', 'Your password has been changed successfully.');
                return res.redirect('/login');
        }
        })
        .catch(err => {console.log(err)});
};
