
const Product = require('../models/product');
const { validationResult } = require('express-validator');
const User = require('../models/user');
const sendMail = require('../util/sendgrid');
const notificationController = require('./notification');
const { sendPushNotification } = require('../util/onesignal');
const createSellerNotification = (userId, notification) => {
    notificationController.createNotification(userId, notification)
        .catch(error => {
            console.error('Notification creation failed:', error);
        });
};


exports.getProduct = (req, res, next) => {
    Product.find()
        .populate('userId')
        .sort({ createdAt: -1 })
        .then(products => {
            res.render('admin/submittedProduct', {
                prods: products,
                path: '/admin/submittedProduct',
                pageTitle: 'All Products'
            });
        })
        .catch(err => next(err));
};

exports.getEditProduct = (req, res, next) => {
    const prodId = req.params.productId;

    Product.findOne({
        _id: prodId,
        userId: req.user._id
    })
    .then(product => {
        if (!product) {
            req.flash('error', 'Product not found or you do not have permission to edit it.');
            return res.redirect('/my-product');
        }

        // Clear any old success message
        req.flash('success');

        res.render('shop/add-product', {
            pageTitle: 'Edit Product',
            path: '/edit-product',
            editing: true,
            product: product,
            errorMessage: null,
            successMessage: null,
            errors: []
        });
    })
    .catch(err => next(err));
};

exports.getSellerApplication = (req, res, next) => {
    User.find({
    sellerStatus: { $in: ['pending', 'approved', 'rejected', 'suspended', 'revoked']}
})
        .sort({ createdAt: -1 })
        .then(users => {
            res.render('admin/seller', {
                users: users,
                path: '/sellerApplication',
                pageTitle: 'Seller Applications'
            });
        })
        .catch(err => next(err));
};

exports.getSellerApplicationDetails = (req, res, next) => {
    User.findById(req.params.id)
        .then(user => {
            if (!user || !user.sellerApplication) {
                return res.redirect('/sellerApplication');
            }

            res.render('admin/sellerDetail', {
                user: user,
                path: '/sellerApplication',
                pageTitle: 'Seller Application Details'
            });
        })
        .catch(err => next(err));
};

exports.getProductDetails = (req, res, next) => {
    Product.findById(req.params.productId)
        .populate('userId', 'name email phoneNumber')
        .then(product => {
            if (!product) {
                return res.status(404).render('404', {
                    pageTitle: 'Product Not Found',
                    path: ''
                });
            }

            res.render('admin/product-detail', {
                product: product,
                seller: product.userId,
                pageTitle: 'Product Details',
                path: '/admin/product/:productId'
            });
        })
        .catch(err => next(err));
};


exports.getBecomeSeller = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please sign in first.');
        return res.redirect('/login');
    }

    const hasApplied = Boolean(
    req.user.sellerApplication &&
    req.user.sellerApplication.shopName
);

if (hasApplied) {
    req.flash(
        'error',
        'You have already submitted a seller application. Check your notification for update. '
    );

    return res.redirect('/');
}

    const errorMessages = req.flash('error');

    return res.render('admin/become-seller', {
        path: '/become-seller',
        pageTitle: 'Become a Seller',
        errorMessage: errorMessages.length ? errorMessages[0] : null,
        oldInput: {
            name: '',
            email: '',
            phoneNumber: '',
            shopName: '',
            category: '',
            address: '',
            city: '',
            country: ''
        }
    });
};

exports.getEditSeller = (req,res,next) => {
    if (!req.user) {
        req.flash('error', 'Please sign in first.');
        return res.redirect('/login');
    }

    if (
        req.user.sellerStatus !== 'rejected' ||
        !req.user.sellerApplication
    ) {
        req.flash('error', 'There is no rejected seller application to edit.');
        return res.redirect('/');
    }

    const application = req.user.sellerApplication;

    res.render('admin/become-seller', {
        path: '/edit-seller',
        pageTitle: 'Edit Seller Application',
        isEdit: true,
        rejectionReason: req.user.sellerRejectionReason || '',
        errorMessage: null,
        successMessage: null,
        oldInput: {
            name: application.name || '',
            email: application.email || '',
            phoneNumber: application.phoneNumber || '',
            shopName: application.shopName || '',
            category: application.category || '',
            address: application.address || '',
            city: application.city || '',
            country: application.country || ''
        }
    });
}

exports.postEditRejectSeller = (req,res,next) => {
    if (!req.user) {
        req.flash('error', 'Please sign in first.');
        return res.redirect('/login');
    }

    if (
        req.user.sellerStatus !== 'rejected' ||
        !req.user.sellerApplication
    ) {
        req.flash('error', 'There is no rejected seller application to edit.');
        return res.redirect('/');
    }

       const name = String(req.body.name || '')
        .trim()
        .replace(/\s+/g, ' ');

    const email = String(req.body.email || '')
        .trim()
        .toLowerCase();

    const phoneNumber = String(req.body.phoneNumber || '')
        .trim();

    const shopName = String(req.body.shopName || '')
        .trim()
        .replace(/\s+/g, ' ');

    const category = String(req.body.category || '').trim();
    const address = String(req.body.address || '').trim();
    const city = String(req.body.city || '').trim();
    const country = String(req.body.country || '').trim();

    const oldInput = {
        name,
        email,
        phoneNumber,
        shopName,
        category,
        address,
        city,
        country
    };

    const renderEditForm = (message) => {
        return res.status(422).render('admin/become-seller', {
            path: '/edit-seller',
            pageTitle: 'Edit Seller Application',
            isEdit: true,
            rejectionReason: req.user.sellerRejectionReason || '',
            errorMessage: message,
            successMessage: null,
            oldInput
        });
    };

    if (
        !name ||
        !email ||
        !phoneNumber ||
        !shopName ||
        !category ||
        !address ||
        !city ||
        !country
    ) {
        return renderEditForm('Please complete all required fields.');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return renderEditForm('Please enter a valid email address.');
    }

    if (name.length > 100 || shopName.length > 100) {
        return renderEditForm('Name and shop name must not exceed 100 characters.');
    }

    if (address.length > 250) {
        return renderEditForm('Business address must not exceed 250 characters.');
    }

    const normalizeNigerianPhone = (phone) => {
        let digits = String(phone || '').replace(/\D/g, '');

        if (digits.startsWith('0') && digits.length === 11) {
            digits = '234' + digits.slice(1);
        } else if (digits.length === 10) {
            digits = '234' + digits;
        }

        return digits;
    };

    const normalizedPhone = normalizeNigerianPhone(phoneNumber);

    if (!/^234[789]\d{9}$/.test(normalizedPhone)) {
        return renderEditForm('Please enter a valid Nigerian phone number.');
    }

    const activeApplications = {
        _id: { $ne: req.user._id },
        sellerStatus: { $in: ['pending', 'approved'] }
    };

    const escapedShopName = shopName.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
    );

    User.findOne({
        ...activeApplications,
        'sellerApplication.shopName': {
            $regex: new RegExp('^' + escapedShopName + '$', 'i')
        }
    })
        .then(existingShop => {
            if (existingShop) {
                return renderEditForm(
                    'This shop name is already taken. Please choose another.'
                );
            }

            return User.findOne({
                ...activeApplications,
                'sellerApplication.email': email
            });
        })
        .then(existingEmail => {
            if (res.headersSent) {
                return;
            }

            if (existingEmail) {
                return renderEditForm(
                    'This email is already used by another seller application.'
                );
            }

            return User.find({
                ...activeApplications,
                'sellerApplication.phoneNumber': { $exists: true }
            })
                .select('sellerApplication.phoneNumber')
                .then(users => {
                    const existingPhone = users.find(user => {
                        return normalizeNigerianPhone(
                            user.sellerApplication.phoneNumber
                        ) === normalizedPhone;
                    });

                    if (existingPhone) {
                        return renderEditForm(
                            'This phone number is already used by another seller application.'
                        );
                    }

                    req.user.sellerApplication = {
                        name,
                        email,
                        phoneNumber: normalizedPhone,
                        shopName,
                        category,
                        address,
                        city,
                        country
                    };

                    // Send the edited application back for review
                    req.user.sellerStatus = 'pending';

                    // Clear the previous rejection reason
                    req.user.sellerRejectionReason = '';

                    return req.user.save()
                        .then(() => {
                            req.flash(
                                'success',
                                'Your updated seller application has been resubmitted for review.'
                            );

                            return res.redirect('/');
                        });
                });
        })
        .catch(err => next(err));
}

exports.revokeSellerStatus = (req, res, next) => {
    
    const userId = req.params.id;

    if (!userId) {
        req.flash('errors', 'Invalid user ID.');
        return res.redirect('/sellerApplication');
    }
    User.findById(userId)
        .then(user => {
            if (!user) {
                req.flash('errors', 'User not found.');
                return res.redirect('/sellerApplication');
            }
            if(user.sellerStatus !== 'approved') {
                req.flash('errors', 'Invalid seller status.');
                return res.redirect('/sellerApplication');
            }
            user.sellerStatus = 'revoked';
            return user.save();
        })
        .then(() => {
            req.flash('success', 'Seller status revoked successfully.');
            return res.redirect('/sellerApplication');
        })
        .catch(err => next(err));
};

exports.suspendSeller = (req, res, next) => {
    const userId = req.params.id;

    if (!userId) {
        req.flash('errors', 'Invalid user ID.');
        return res.redirect('/sellerApplication');
    }

    User.findById(userId)
        .then(user => {
            if (!user) {
                req.flash('errors', 'User not found.');
                return res.redirect('/sellerApplication');
            }

            if (user.sellerStatus !== 'approved') {
                req.flash('errors', 'Only approved sellers can be suspended.');
                return res.redirect(`/sellerApplication/${userId}`);
            }

            return user.suspendSellerStatus()
                .then(() => {
                    req.flash('success', 'Seller suspended successfully.');
                    return res.redirect(`/sellerApplication/${userId}`);
                });
        })
        .catch(next);
};


exports.reinstateSeller = (req, res, next) => {
    const userId = req.params.id;

    User.findById(userId)
        .then(user => {
            if (!user) {
                req.flash('error', 'Seller not found.');
                return res.redirect('/sellerApplication');
            }

            return user.reinstateSellerStatus()
                .then(() => {
                    req.flash(
                        'success',
                        'Seller has been reinstated successfully.'
                    );

                    return res.redirect(`/sellerApplication/${userId}`);
                });
        })
        .catch(err => {
            console.error('REINSTATE SELLER ERROR:', err);

            req.flash(
                'error',
                'Unable to reinstate this seller. Please try again.'
            );

            return res.redirect(`/sellerApplication/${userId}`);
        });
};


exports.postApproveBecomeSeller = (req, res, next) => {
    User.findById(req.params.id)
        .then(user => {
            if (!user) {
                req.flash('errors', 'User not found.');
                return res.redirect('/sellerApplication');
            }

            if (user.sellerStatus !== 'pending') {
                req.flash('errors', 'This seller application is not pending.');
                return res.redirect('/sellerApplication');
            }

            user.sellerStatus = 'approved';

            return user.save()
                .then(() => {
                    const name = user.sellerApplication.name || user.name;
                    const email = user.email;

                 sendMail({
    to: email,
    from: process.env.SENDGRID_EMAIL,
    subject: 'Your Seller Application Has Been Approved! | Zeal ',
    text: `Hello ${name},

Congratulations! Your seller application has been approved.

Your Zeal Inc seller account is now active. You can start adding products and managing your shop.

Start selling now!!

Thank you for choosing Zeal Inc.

The Zeal Team`,
    html: `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Seller Application Approved</title>
        </head>

        <body style="
            margin: 0;
            padding: 0;
            background-color: #f3f5f8;
            font-family: Arial, Helvetica, sans-serif;
            color: #1f2937;
        ">

            <table width="100%" cellpadding="0" cellspacing="0"
                style="background-color: #f3f5f8; padding: 40px 15px;">

                <tr>
                    <td align="center">

                        <table width="100%" cellpadding="0" cellspacing="0"
                            style="
                                max-width: 600px;
                                background-color: #ffffff;
                                border-radius: 12px;
                                overflow: hidden;
                                box-shadow: 0 4px 20px rgba(0,0,0,0.05);
                            ">

                            <!-- Header -->
                            <tr>
                                <td align="center"
                                    style="
                                        background-color: #111827;
                                        padding: 28px 20px;
                                    ">

                                    <h1 style="
                                        margin: 0;
                                        color: #ffffff;
                                        font-size: 25px;
                                        font-weight: 700;
                                        letter-spacing: 1px;
                                    ">
                                        ZEAL <span style="color: #22c55e;">DATA</span>
                                    </h1>

                                    <p style="
                                        margin: 8px 0 0;
                                        color: #9ca3af;
                                        font-size: 12px;
                                        letter-spacing: 1.5px;
                                    ">
                                        YOUR MARKETPLACE. YOUR OPPORTUNITY.
                                    </p>

                                </td>
                            </tr>

                            <!-- Main Content -->
                            <tr>
                                <td style="padding: 40px 35px;">

                                    <!-- Approval Icon -->
                                    <div style="
                                        width: 65px;
                                        height: 65px;
                                        line-height: 65px;
                                        text-align: center;
                                        background-color: #dcfce7;
                                        border-radius: 50%;
                                        margin: 0 auto 25px;
                                        color: #16a34a;
                                        font-size: 32px;
                                    ">
                                        &#10003;
                                    </div>

                                    <h2 style="
                                        margin: 0 0 15px;
                                        text-align: center;
                                        font-size: 25px;
                                        color: #111827;
                                    ">
                                        You're Approved!
                                    </h2>

                                    <p style="
                                        text-align: center;
                                        color: #16a34a;
                                        font-size: 13px;
                                        font-weight: bold;
                                        letter-spacing: 1px;
                                        margin: 0 0 30px;
                                    ">
                                        SELLER APPLICATION APPROVED
                                    </p>

                                    <p style="font-size: 15px; line-height: 1.8;">
                                        Hello <strong>${name}</strong>,
                                    </p>

                                    <p style="
                                        font-size: 15px;
                                        line-height: 1.8;
                                        color: #4b5563;
                                    ">
                                        Congratulations! We're pleased to inform
                                        you that your application to become a seller
                                        on <strong>Zeal Inc</strong> has been
                                        successfully approved.
                                    </p>

                                    <p style="
                                        font-size: 15px;
                                        line-height: 1.8;
                                        color: #4b5563;
                                    ">
                                        Your seller account is now active. You can
                                        start adding products, building your shop,
                                        and reaching potential customers on our
                                        marketplace.
                                    </p>

                                    <!-- Benefits -->
                                    <table width="100%" cellpadding="0" cellspacing="0"
                                        style="
                                            background-color: #f9fafb;
                                            border: 1px solid #e5e7eb;
                                            border-radius: 8px;
                                            margin: 25px 0;
                                        ">
                                        <tr>
                                            <td style="padding: 20px;">

                                                <p style="
                                                    margin: 0 0 12px;
                                                    font-size: 14px;
                                                    font-weight: bold;
                                                    color: #111827;
                                                ">
                                                    Here's what you can do next:
                                                </p>

                                                <p style="
                                                    margin: 8px 0;
                                                    font-size: 14px;
                                                    color: #4b5563;
                                                ">
                                                    &#10003; Add your first product
                                                </p>

                                                <p style="
                                                    margin: 8px 0;
                                                    font-size: 14px;
                                                    color: #4b5563;
                                                ">
                                                    &#10003; Manage your shop
                                                </p>

                                                <p style="
                                                    margin: 8px 0 0;
                                                    font-size: 14px;
                                                    color: #4b5563;
                                                ">
                                                    &#10003; Start reaching customers
                                                </p>

                                            </td>
                                        </tr>
                                    </table>

                                    <!-- CTA -->
                                    <table width="100%" cellpadding="0" cellspacing="0">
                                        <tr>
                                            <td align="center" style="padding: 15px 0 25px;">

                                                <a href="${process.env.BASE_URL}/add-product"
                                                    style="
                                                        display: inline-block;
                                                        background-color: #16a34a;
                                                        color: #ffffff;
                                                        text-decoration: none;
                                                        padding: 16px 35px;
                                                        border-radius: 7px;
                                                        font-size: 15px;
                                                        font-weight: bold;
                                                    ">
                                                    Start Selling Now &#8594;
                                                </a>

                                            </td>
                                        </tr>
                                    </table>

                                    <p style="
                                        font-size: 14px;
                                        line-height: 1.8;
                                        color: #6b7280;
                                    ">
                                        We're excited to have you as part of our
                                        growing seller community. We look forward
                                        to seeing what you bring to the marketplace.
                                    </p>

                                    <p style="
                                        font-size: 14px;
                                        line-height: 1.8;
                                        color: #374151;
                                    ">
                                        Best regards,<br>
                                        <strong>The Zeal Inc Team</strong>
                                    </p>

                                </td>
                            </tr>

                            <!-- Footer -->
                            <tr>
                                <td align="center"
                                    style="
                                        background-color: #f9fafb;
                                        border-top: 1px solid #e5e7eb;
                                        padding: 25px 20px;
                                    ">

                                    <p style="
                                        margin: 0 0 8px;
                                        color: #111827;
                                        font-size: 14px;
                                        font-weight: bold;
                                    ">
                                        ZEAL 
                                    </p>

                                    <p style="
                                        margin: 0 0 12px;
                                        color: #9ca3af;
                                        font-size: 12px;
                                        line-height: 1.7;
                                    ">
                                        Connecting buyers and sellers.<br>
                                        Making online commerce easier.
                                    </p>

                                    <p style="
                                        margin: 0;
                                        color: #9ca3af;
                                        font-size: 11px;
                                    ">
                                        &copy; ${new Date().getFullYear()} Zeal Inc.
                                        All rights reserved.
                                    </p>

                                    <p style="
                                        margin: 12px 0 0;
                                        color: #9ca3af;
                                        font-size: 11px;
                                    ">
                                        This is an automated email.
                                        Please do not reply directly.
                                    </p>

                                </td>
                            </tr>

                        </table>

                    </td>
                </tr>
            </table>

        </body>
        </html>
    `
})
  .then(() => {
            // Send push notification to the seller
            createSellerNotification(user._id, {
    type: 'account',
    title: 'Seller Application Approved!',
    message: 'Congratulations! Your seller application has been approved. Your seller account is now active, and you can start listing products on Zeal Marketplace.',
    link: '/add-product'
});
        })
                    .then(() => {
                        console.log('Seller approval email sent.');
                    })
                    .catch(error => {
                        console.error('Seller approval email failed:', error.message);
                    })
                    .then(() => {
                        req.flash('success', 'Seller application approved successfully.');
                        return res.redirect('/sellerApplication');
                    });
                });
        })
        .catch(err => {
            if (res.headersSent) {
                return next(err);
            }

            console.error(err);
            req.flash('errors', 'Something went wrong while approving the application.');
            return res.redirect('/sellerApplication');
        });
};


exports.postRejectBecomeSeller = (req, res, next) => {
    const userId = req.params.id;

    const rejectReason = String(req.body.rejectReason || '')
        .trim();

    if (rejectReason.length < 5 || rejectReason.length > 500) {
        req.flash(
            'error',
            'Rejection message must be between 5 and 500 characters.'
        );

        return res.redirect(`/sellerApplication/${userId}`);
    }

    User.findById(userId)
        .then(user => {
            if (!user) {
                req.flash('error', 'User not found.');
                return res.redirect('/sellerApplication');
            }

            if (user.sellerStatus !== 'pending') {
                req.flash(
                    'error',
                    'This seller application is not pending.'
                );

                return res.redirect('/sellerApplication');
            }

            // Save rejection status and reason
            user.sellerStatus = 'rejected';
            user.sellerRejectionReason = rejectReason;

            return user.save()
                .then(() => {
                    const name =
                        user.sellerApplication.name || user.name;

                    const email = user.email;

                    // Escape the rejection message before inserting it into HTML
                    const safeReason = rejectReason
                        .replace(/&/g, '&amp;')
                        .replace(/</g, '&lt;')
                        .replace(/>/g, '&gt;')
                        .replace(/"/g, '&quot;')
                        .replace(/'/g, '&#39;')
                        .replace(/\n/g, '<br>');

                    return sendMail({
                        to: email,
                        from: process.env.SENDGRID_EMAIL,
                        subject: 'Seller Application Update - Zeal Inc',

                        text: `
Hello ${name},

Unfortunately, your seller application for ${
                            user.sellerApplication.shopName || 'your shop'
                        } has been rejected.

Reason:
${rejectReason}

You can review the reason and update your application if resubmission is available.

Thank you,
Zeal Inc
                        `,

                        html: `
                            <div style="
                                font-family: Arial, sans-serif;
                                max-width: 600px;
                                margin: 0 auto;
                                padding: 25px;
                                color: #1f2937;
                                line-height: 1.7;
                            ">
                                <h2 style="color: #dc2626;">
                                    Seller Application Update
                                </h2>

                                <p>Hello ${name},</p>

                                <p>
                                    Unfortunately, your seller application
                                    for <strong>${
                                        user.sellerApplication.shopName ||
                                        'your shop'
                                    }</strong>
                                    has been rejected.
                                </p>

                                <div style="
                                    background: #fef2f2;
                                    border: 1px solid #fecaca;
                                    border-radius: 8px;
                                    padding: 16px;
                                    margin: 20px 0;
                                ">
                                    <h3 style="
                                        margin-top: 0;
                                        color: #b91c1c;
                                    ">
                                        Reason for rejection
                                    </h3>

                                    <p style="margin-bottom: 0;">
                                        ${safeReason}
                                    </p>
                                </div>

                                <p>
                                    Please review the reason above.
                                    You may update and resubmit your
                                    application if resubmission is available.
                                </p>

                                <p>
                                    Thank you,<br>
                                    <strong>Zeal Inc</strong>
                                </p>
                            </div>
                        `
                    })
                      .then(() => {
            // Send push notification to the seller
          createSellerNotification(user._id, {
    type: 'account',
    title: 'Seller Application Rejected',
    message: `Unfortunately, your seller application has been rejected. Reason: ${rejectReason}`,
    link: '/edit-seller'
});
        })
                    .then(() => {
                        console.log('Seller rejection email sent.');
                    })
                    .catch(error => {
                        console.error(
                            'Seller rejection email failed:',
                            error.message
                        );
                    })
                    .then(() => {
                        req.flash(
                            'success',
                            'Seller application rejected. The rejection reason has been saved.'
                        );

                        return res.redirect('/sellerApplication');
                    });
                });
        })
        .catch(err => {
            console.error(err);
            next(err);
        });
};


exports.postBecomeSeller = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(422).render('admin/become-seller', {
            pageTitle: 'Become a Seller',
            path: '/become-seller',
            errorMessage: errors.array()[0].msg,
            successMessage: null,
            oldInput: req.body
        });
    }

    if (!req.user) {
        req.flash('error', 'Please sign in first.');
        return res.redirect('/login');
    }

    const name = String(req.body.name || '')
        .trim()
        .replace(/\s+/g, ' ');

    const email = String(req.body.email || '')
        .trim()
        .toLowerCase();

        const normalizeNigerianPhone = (phone) => {
    let digits = String(phone || '').replace(/\D/g, '');

    // 08012345678 -> 2348012345678
    if (digits.startsWith('0') && digits.length === 11) {
        digits = '234' + digits.slice(1);
    }

    // 8012345678 -> 2348012345678
    if (digits.length === 10) {
        digits = '234' + digits;
    }

    return digits;
};

    const phoneNumber = normalizeNigerianPhone(req.body.phoneNumber);

    const shopName = String(req.body.shopName || '')
        .trim()
        .replace(/\s+/g, ' ');

    const category = String(req.body.category || '').trim();
    const address = String(req.body.address || '').trim();
    const city = String(req.body.city || '').trim();
    const country = String(req.body.country || '').trim();

    const activeApplications = {
        _id: { $ne: req.user._id },
        sellerStatus: { $in: ['pending', 'approved'] }
    };

    // Check shop name first
    User.findOne({
        ...activeApplications,
        'sellerApplication.shopName': {
            $regex: new RegExp(
                '^' + shopName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$',
                'i'
            )
        }
    })
        .then(existingShop => {
            if (existingShop) {
                return res.status(422).render('admin/become-seller', {
                    pageTitle: 'Become a Seller',
                    path: '/become-seller',
                    errorMessage: 'This shop name is already taken. Please choose another shop name.',
                    successMessage: null,
                    oldInput: req.body
                });
            }

            // Check email separately
            return User.findOne({
                ...activeApplications,
                'sellerApplication.email': email
            });
        })
        .then(existingEmail => {
            if (res.headersSent) {
                return;
            }

            if (existingEmail) {
                return res.status(422).render('admin/become-seller', {
                    pageTitle: 'Become a Seller',
                    path: '/become-seller',
                    errorMessage: 'This email is already used for another seller application.',
                    successMessage: null,
                    oldInput: req.body
                });
            }

            // Get applications with phone numbers
            return User.find({
                ...activeApplications,
                'sellerApplication.phoneNumber': { $exists: true }
            })
                .select('sellerApplication.phoneNumber')
                .then(users => {
                    const existingPhone = users.find(user => {
                        const savedPhone = normalizeNigerianPhone(
                            user.sellerApplication.phoneNumber
                        );

                        return savedPhone === phoneNumber;
                    });

                    if (existingPhone) {
                        return res.status(422).render('admin/become-seller', {
                            pageTitle: 'Become a Seller',
                            path: '/become-seller',
                            errorMessage: 'This phone number is already used for another seller application.',
                            successMessage: null,
                            oldInput: req.body
                        });
                    }

                    // Save application if all three checks pass
                    req.user.sellerApplication = {
                        name,
                        email,
                        phoneNumber,
                        shopName,
                        category,
                        address,
                        city,
                        country
                    };

                    req.user.sellerStatus = 'pending';
                    req.user.sellerRejectionReason = '';

                    return req.user.save()
                        .then(() => {
                            req.flash(
                                'success',
                                'Your seller application has been successfully submitted. We will get back to you in two business days. '
                            );

                            res.redirect('/');
                        });
                });
        })
        .catch(err => next(err));
};

exports.postEditProduct = (req,res,next) => {
     
        if (!req.user || req.user.sellerStatus !== 'approved') {
        req.flash('error', 'You must be an approved seller to edit products.');
        return res.redirect('/add-product');
    }

    const prodId = req.params.productId;

    const title = String(req.body.title || '').trim();
    const image = req.file ;
    const price = Number(req.body.price);
    const description = String(req.body.description || '').trim();
    const phoneNumber = String(req.body.phoneNumber || '').trim();
    const category = String(req.body.category || '').trim();
    const subcategory = String(req.body.subcategory || '').trim();
    const condition = String(req.body.condition || '').trim();
    const isNegotiable = req.body.isNegotiable === 'true';

    let attributes = req.body.attributes || {};
    let additionalFeatures = req.body.additionalFeatures || [];

    // Check validation errors
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(422).render('shop/add-product', {
            pageTitle: 'Edit Product',
            path: '/edit-product',
            errorMessage: errors.array()[0].msg,
            editing: true,
            hasError: true,
            product: {
                _id: prodId,
                title,
                image,
                price: req.body.price,
                description,
                phoneNumber,
                category,
                subcategory,
                condition,
                isNegotiable,
                attributes,
                additionalFeatures
            }
        });
    }

    // Validate attributes
    if (
        typeof attributes !== 'object' ||
        attributes === null ||
        Array.isArray(attributes)
    ) {
        req.flash('error', 'Invalid product attributes.');
        return res.redirect('/edit-product/' + prodId);
    }

    // Validate additional features
    if (!Array.isArray(additionalFeatures)) {
        additionalFeatures = [additionalFeatures];
    }

    additionalFeatures = additionalFeatures
        .map(feature => String(feature).trim())
        .filter(feature => feature.length > 0);

    // Validate required fields
    if (
        !title ||
        !description ||
        !phoneNumber ||
        !category ||
        !subcategory ||
        !condition ||
        !Number.isFinite(price) ||
        price <= 0
    ) {
        req.flash('error', 'Please complete all required fields and enter a valid price.');
        return res.redirect('/edit-product/' + prodId);
    }

    // Clean attributes
    const cleanedAttributes = {};

    Object.keys(attributes).forEach(key => {
        const cleanKey = String(key).trim();
        const cleanValue = String(attributes[key] || '').trim();

        if (cleanKey && cleanValue) {
            cleanedAttributes[cleanKey] = cleanValue;
        }
    });

    Product.findOne({
         _id: prodId,
        userId: req.user._id
    })
    .then(product => {
        if(!product) {
            req.flash('error', 'Product not found or you do not have permission to edit this product.');
            return res.redirect('/my-product');
        }
        product.title = title;
        product.file = image;
        product.price = price;
        product.description = description;
        product.phoneNumber = phoneNumber;
        product.category = category;
        product.subcategory = subcategory;
        product.condition = condition;
        product.isNegotiable = isNegotiable;
        product.attributes = cleanedAttributes;
        product.additionalFeatures = additionalFeatures;
        return product.save();
    })
    .then(() => {
        req.flash('success', 'Product updated successfully.');
        return res.redirect('/add-product')
    })
   
       
    
    .catch(err => {
        console.error('Error updating product:', err);
        req.flash('error', 'An error occurred while updating the product.');
        res.redirect('/my-product');
    });

}

exports.postAddProduct = (req, res, next) => {
    console.log('========== ADD PRODUCT REQUEST STARTED ==========');
console.log('USER:', req.user?._id);
console.log('SELLER STATUS:', req.user?.sellerStatus);
console.log('BODY:', req.body);
console.log('FILE:', req.file);

    if (!req.user || req.user.sellerStatus !== 'approved') {
        req.flash('error', 'You must be an approved seller to post products.');
        return res.redirect('/add-product');
    }

    const title = String(req.body.title || '').trim();
    const price = Number(req.body.price);
    const description = String(req.body.description || '').trim();
    const image = req.file;
    const phoneNumber = String(req.body.phoneNumber || '').trim();
    const category = String(req.body.category || '').trim();
    const subcategory = String(req.body.subcategory || '').trim();
    const condition = String(req.body.condition || '').trim();
    const isNegotiable = req.body.isNegotiable === 'true';

    let attributes = req.body.attributes || {};
    let additionalFeatures = req.body.additionalFeatures || [];

    // Validate attributes
    if (
        typeof attributes !== 'object' ||
        attributes === null ||
        Array.isArray(attributes)
    ) {
        req.flash('error', 'Invalid product attributes. Please check the form.');
        return res.redirect('/add-product');
    }

    // Convert additional features into an array
    if (!Array.isArray(additionalFeatures)) {
        additionalFeatures = [additionalFeatures];
    }

    additionalFeatures = additionalFeatures
        .map(feature => String(feature).trim())
        .filter(feature => feature.length > 0);

    // Validate required fields
    if (
        !title ||
        !description ||

        !phoneNumber ||
        !category ||
        !subcategory ||
        !condition ||
        !Number.isFinite(price) ||
        price <= 0
    ) {
        req.flash(
            'error',
            'Please complete all required fields and enter a valid price.'
        );

        return res.redirect('/add-product');
    }

    // Clean product attributes
    const cleanedAttributes = new Map();

    Object.entries(attributes).forEach(([key, value]) => {
        const cleanKey = String(key).trim();
        const cleanValue = String(value || '').trim();

        if (cleanKey && cleanValue) {
            cleanedAttributes.set(cleanKey, cleanValue);
        }
    });

if(!image) {
      return res.status(500).render('shop/add-product', {
                pageTitle: 'Add Product',
                path: '/add-product',
                editing: false,
                hasError: true,
                product: {
        title: title,
        price: price,
        description: description,
        phoneNumber: phoneNumber,
        category: category,
        subcategory: subcategory,
        condition: condition,
        isNegotiable: isNegotiable,
        attributes: cleanedAttributes,
        additionalFeatures: additionalFeatures
                },
                errorMessage:'Attached file is not an image.',
                successMessage: null,
                validationErrors: [],
            });
} 

    const error = validationResult(req);

    if (!error.isEmpty()) {
        req.flash('error', error.array()[0].msg);
        return res.redirect('/add-product');
    }

    const imageUrl = image.path;

    const product = new Product({
        title,
        price,
        description,
        imageUrl,
        phoneNumber,
        category,
        subcategory,
        condition,
        isNegotiable,
        attributes: cleanedAttributes,
        additionalFeatures,
        userId: req.user._id
    });

  product.save()
    .then(savedProduct => {
        console.log('PRODUCT SAVED:', savedProduct._id);

        createSellerNotification(req.user._id, {
            type: 'product',
            title: 'Product Added Successfully',
            message: `Your product "${product.title}" has been successfully added to Zeal Marketplace and is now available to customers.`,
            link: '/my-product'
        });

        Promise.resolve()
            .then(() => sendPushNotification({
                externalId: req.user._id.toString(),
                title: 'Product Added Successfully',
                message: `Your product "${product.title}" has been successfully added to Zeal Marketplace and is now available to customers.`
            }))
            .catch(error => {
                console.error('PUSH NOTIFICATION ERROR:', error);
            });

        req.flash(
            'success',
            'Your product has been posted successfully!'
        );

        return res.redirect('/add-product');
    })
    .catch(err => {
        console.error('PRODUCT SAVE ERROR:', err);

        if (res.headersSent) {
            return next(err);
        }

        req.flash(
            'error',
            'We could not publish your product. Please try again.'
        );

        return res.redirect('/add-product');
    });
};

exports.postDeleteProduct = async (req, res, next) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Please log in to continue.'
            });
        }

        const prodId = req.body.productId;

        if (!prodId || !require('mongoose').Types.ObjectId.isValid(prodId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID.'
            });
        }

        const product = await Product.findOne({
            _id: prodId,
            userId: req.user._id
        });

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found or you are not authorized to delete it.'
            });
        }

        await Product.findByIdAndDelete(prodId);

        return res.status(200).json({
            success: true,
            message: 'Product deleted successfully.',
            productId: prodId
        });

    } catch (err) {
        console.error('DELETE PRODUCT ERROR:', err);

        return res.status(500).json({
            success: false,
            message: 'Unable to delete product. Please try again.'
        });
    }
};
