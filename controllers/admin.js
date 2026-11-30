
const Product = require('../models/product');
const { validationResult } = require('express-validator');
const User = require('../models/user');
const sendMail = require('../util/sendgrid');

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

exports.getSellerApplication = (req, res, next) => {
    User.find({
    sellerStatus: { $in: ['pending', 'approved', 'rejected'] }
})
        .sort({ createdAt: -1 })
        .then(users => {
            res.render('admin/seller', {
                users: users,
                path: '/admin/sellerApplication',
                pageTitle: 'Seller Applications'
            });
        })
        .catch(err => next(err));
};

exports.getSellerApplicationDetails = (req, res, next) => {
    User.findById(req.params.id)
        .then(user => {
            if (!user || !user.sellerApplication) {
                return res.redirect('/admin/sellerApplication');
            }

            res.render('admin/sellerDetail', {
                user: user,
                path: '/admin/sellerApplication',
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
        'You have already submitted a seller application. Check your notification for '
    );

    return res.redirect('/index');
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

exports.postApproveBecomeSeller = (req, res, next) => {
    User.findById(req.params.id)
        .then(user => {
            if (!user) {
                req.flash('errors', 'User not found.');
                return res.redirect('/admin/sellerApplication');
            }

            if (user.sellerStatus !== 'pending') {
                req.flash('errors', 'This seller application is not pending.');
                return res.redirect('/admin/sellerApplication');
            }

            user.sellerStatus = 'approved';

            return user.save()
                .then(() => {
                    const name = user.sellerApplication.name || user.name;
                    const email = user.sellerApplication.email || user.email;

                    sendMail({
                        to: email,
                        from: process.env.SENDGRID_EMAIL,
                        subject: 'Seller Application Approved - Zeal Data',
                        text: `Hello ${name}, your seller application has been approved. You can now start selling on Zeal Data.`,
                        html: `
                            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
                                <h2>Seller Application Approved!</h2>
                                <p>Hello ${name},</p>
                                <p>
                                    Congratulations! Your application to become
                                    a seller on Zeal Data has been approved.
                                </p>
                                <p>You can now start listing your products.</p>
                                <p>
                                    <a href="${process.env.BASE_URL}/add-product">
                                        Start Selling
                                    </a>
                                </p>
                                <p>Thank you for joining Zeal Data.</p>
                            </div>
                        `
                    })
                    .then(() => {
                        console.log('Seller approval email sent.');
                    })
                    .catch(error => {
                        console.error('Seller approval email failed:', error.message);
                    })
                    .then(() => {
                        req.flash('success', 'Seller application approved successfully.');
                        return res.redirect('/admin/sellerApplication');
                    });
                });
        })
        .catch(err => {
            if (res.headersSent) {
                return next(err);
            }

            console.error(err);
            req.flash('errors', 'Something went wrong while approving the application.');
            return res.redirect('/admin/sellerApplication');
        });
};

exports.postRejectBecomeSeller = (req,res,next) => {
    const userId = req.params.id;

    User.findById(userId)
    .then(user => {
        if(!user) {
             req.flash('error', 'User not found.');
                return res.redirect('/admin/sellerApplication');
        }
              if (user.sellerStatus !== 'pending') {
                req.flash('error', 'This seller application is not pending.');
                return res.redirect('/admin/sellerApplication');
            }

            user.sellerStatus = 'rejected';
            return user.save()
              .then(() => {
                    req.flash('success', 'Seller application rejected successfully.');
                    res.redirect('/admin/sellerApplication');
                });
    })
        .catch(err => {
            console.log(err);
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

                            res.redirect('/index');
                        });
                });
        })
        .catch(err => next(err));
};

exports.postAddProduct = (req, res, next) => {
    if (!req.user || req.user.sellerStatus !== 'approved') {
        req.flash('error', 'You must be an approved seller to post products.');
        return res.redirect('/index');
    }

    const title = req.body.title;
    const price = Number(req.body.price);
    const description = req.body.description;
    const phoneNumber = req.body.phoneNumber;
    const category = req.body.category;
    const subcategory = req.body.subcategory;
    const condition = req.body.condition;
    const isNegotiable = req.body.isNegotiable === 'on';

    let attributes = req.body.attributes || {};
    let additionalFeatures = req.body.additionalFeatures || [];

    if (
        typeof attributes !== 'object' ||
        attributes === null ||
        Array.isArray(attributes)
    ) {
        return res.redirect('/add-product');
    }

    if (!Array.isArray(additionalFeatures)) {
        additionalFeatures = [additionalFeatures];
    }

    additionalFeatures = additionalFeatures
        .map(feature => String(feature).trim())
        .filter(feature => feature.length > 0);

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
        return res.redirect('/add-product');
    }

    const cleanedAttributes = new Map();

    Object.entries(attributes).forEach(([key, value]) => {
        const cleanKey = String(key).trim();
        const cleanValue = String(value).trim();

        if (cleanKey && cleanValue) {
            cleanedAttributes.set(cleanKey, cleanValue);
        }
    });

    const product = new Product({
        title: title.trim(),
        price,
        description: description.trim(),
        phoneNumber: phoneNumber.trim(),
        category: category.trim(),
        subcategory: subcategory.trim(),
        condition,
        isNegotiable,

        attributes: cleanedAttributes,
        additionalFeatures,

        userId: req.user._id
    });

    product.save()
        .then(() => {
            req.flash('success', 'Your product has been posted successfully.');
            res.redirect('/index');
        })
        .catch(err => next(err));
};