const Product =  require('../models/product');
const User =  require('../models/user');

exports.getIndex = async (req, res, next) => {
    const page = Number(req.query.page) || 1;
    const perPage = 40;
const activeSellerIds = await User.distinct('_id');

const products = await Product.find({
    userId: { $in: activeSellerIds }
}).populate('userId')
        .sort({ createdAt: -1 })
        .skip((page - 1) * perPage)
        .limit(perPage)
        .populate('userId')
        .then(products => {
            res.render('shop/', {
                pageTitle: 'Shop',
                path: '/',
                prods: products,
                errorMessage: req.flash('error')[0]
            });
        })
        .catch(err => next(err));
};

exports.getProducts = (req,res,next) => {
    const userId = req.user ? req.user._id : null;
    Product.find({ userId: userId })
        .sort({ createdAt: -1 })
        .then(products => {
            res.render('shop/products', {
                pageTitle: 'Products',
                path: '/products',
                prods: products
            });
        })
        .catch(err => next(err));
};

exports.getMyProducts = (req,res,next) => {
    const userId = req.user ? req.user._id : null;
    Product.find({ userId: userId })
        .sort({ createdAt: -1 })
        .then(products => {
            res.render('shop/my-product', {
                path: '/my-product',
                pageTitle: 'My Products',
                successMessage: req.flash('success')[0] || null,
                errorMessage: req.flash('error')[0] || null,
                prods: products
            });
        })
        .catch(err => next(err));
}
     
exports.getAddProduct = (req,res,next) => {
    res.render('shop/add-product', {
          pageTitle: 'Add Products',
          path: '/add-product',
          editing: false,
          product: null,
           successMessage: req.flash('success')[0] || null,
        errorMessage: req.flash('error')[0] || null,
        errors: []
    })
}

exports.getMyProduct = (req,res,next) => {

}


exports.getProductDetails = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'You must be logged in to view product details.');
        return res.redirect('/login');
    }

    const prodId = req.params.productId;

    Product.findById(prodId)
        .then(product => {
            if (!product) {
                req.flash('error', 'Product not found.');
                return res.redirect('/products');
            }

            return Product.find({
                _id: { $ne: product._id },
                category: product.category,
                subcategory: product.subcategory
            })
                .limit(20)
                .sort({ createdAt: -1 })
                .populate('userId')
                .then(similarAds => {
                    res.render('shop/detail', {
                        pageTitle: product.title,
                        productDetail: product,
                        similarAds: similarAds,
                        path: '/detail',
                        errorMessage: req.flash('error')[0] || null
                    });
                });
        })
        .catch(err => next(err));
};


exports.getProfile = (req,res,next) => {
     if (!req.user) {
        return res.redirect('/login');
    }

    return res.render('shop/profile', {
        path: '/profile',
        pageTitle: 'Profile',
        user: req.user
    });
};

exports.getCart = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'You must be logged in to view the cart.');
        return res.redirect('/login');
    }
    User.findById(req.user._id)
        .populate('cart.items.productId')
        .then(user => {
            res.render('shop/cart', {
                path: '/cart',
                pageTitle: 'Cart',
                cartItems: user.cart.items,
                 successMessage: req.flash('cartSuccess')[0] || null,
                errorMessage: req.flash('cartError')[0] || null,
            });
        })
        .catch(err => next(err));
};

exports.postAddToCart = (req, res, next) => {
    const userId = req.user ? req.user._id : null;
    if(!userId) {
        req.flash('cartError', 'You must be logged in to add products to the cart.');
        return res.redirect('/login');
    }

    const prodId = req.body.productId;
    Product.findById(prodId)
    .then(product => {
        if (!product) {
            req.flash('cartError', 'Product not found.');
            return res.redirect('/products');
        }
        return req.user.addToCart(product);
    })
    .then(result => {
        req.flash('cartSuccess', 'Product added to cart successfully.');
        return res.redirect('/cart');
    })
    .catch(err => {
        console.error(err);
        req.flash('cartError', 'An error occurred while adding the product to the cart. Please try again.');
        return res.redirect('/products');
    })
};


exports.cartDelete = (req, res, next) => {
    const userId = req.user ? req.user._id : null;

    if (!userId) {
        req.flash('cartError', 'You must be logged in to remove products from the cart.');
        return res.redirect('/login');
    }

    const productId = req.params.productId;

    if (!productId || !require('mongoose').Types.ObjectId.isValid(productId)) {
        req.flash('cartError', 'Invalid product.');
        return res.redirect('/cart');
    }

    req.user.cartDeleteItem(productId)
        .then(() => {
            req.flash('cartSuccess', 'Product removed from cart successfully.');
            return res.redirect('/cart');
        })
        .catch(err => {
            console.error(err);
            req.flash('cartError', 'An error occurred while removing the product from the cart. Please try again.');
            return res.redirect('/cart');
        });
};
