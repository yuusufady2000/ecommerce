const Product =  require('../models/product');
const User =  require('../models/user');


const ITEMS_PER_PAGE = 2;

exports.getIndex = async (req, res, next) => {
    try {
        const activeSellerIds = await User.distinct('_id');

        const filter = {
            userId: { $in: activeSellerIds }
        };

        const totalProducts = await Product.countDocuments(filter);

        const totalPages = Math.ceil(totalProducts / ITEMS_PER_PAGE);

        let currentPage = parseInt(req.query.page, 10) || 1;

        currentPage = Math.max(1, currentPage);

        if (totalPages > 0) {
            currentPage = Math.min(currentPage, totalPages);
        }

        const products = await Product.find(filter)
            .populate('userId')
            .sort({ createdAt: -1 })
            .skip((currentPage - 1) * ITEMS_PER_PAGE)
            .limit(ITEMS_PER_PAGE);

        res.render('shop/', {
            pageTitle: 'Shop',
            path: '/',
            prods: products,
            currentPage: currentPage,
            totalPages: totalPages,
            totalProducts: totalProducts,
            errorMessage: req.flash('error')[0] || null
        });

    } catch (err) {
        next(err);
    }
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


exports.getProductDetails = async (req, res, next) => {
    // if (!req.user) {
    //     req.flash('error', 'You must be logged in to view product details.');
    //     return res.redirect('/login');
    // }

    try {
        const prodId = req.params.productId;

        const product = await Product.findById(prodId)
            .populate('userId');

        if (!product || !product.userId) {
            req.flash('error', 'Product not found.');
            return res.redirect('/products');
        }

        const similarAds = await Product.find({
            _id: { $ne: product._id },
            category: product.category,
            subcategory: product.subcategory,
            userId: { $in: await User.distinct('_id') }
        })
            .limit(20)
            .sort({ createdAt: -1 })
            .populate('userId');

        res.render('shop/detail', {
            pageTitle: product.title,
            productDetail: product,
            similarAds,
            path: '/detail',
            errorMessage: req.flash('error')[0] || null
        });

    } catch (err) {
        next(err);
    }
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

exports.getCart = async (req, res, next) => {
    try {
        if (!req.user) {
            req.flash('error', 'You must be logged in to view the cart.');
            return res.redirect('/login');
        }

        const user = await User.findById(req.user._id)
            .populate({
                path: 'cart.items.productId',
                populate: {
                    path: 'userId',
                    model: 'User'
                }
            });

        if (!user) {
            req.flash('error', 'User account not found.');
            return res.redirect('/login');
        }

        const originalItems = user.cart.items;

        user.cart.items = originalItems.filter(item => {
            return item.productId && item.productId.userId;
        });

        if (user.cart.items.length !== originalItems.length) {
            await user.save();
        }

        res.render('shop/cart', {
            path: '/cart',
            pageTitle: 'Cart',
            cartItems: user.cart.items,
            successMessage: req.flash('cartSuccess')[0] || null,
            errorMessage: req.flash('cartError')[0] || null
        });

    } catch (err) {
        next(err);
    }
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

    const productId = req.body.productId;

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



exports.postCheckout = (req,res,next) => {
  req.user
  .populate('cart.items.productId')
  .then(user => {
    const products = user.cart.items.map(i => {
     return {
          product:{ ...i.productId._doc},
          productname: i.productId.title,
          quantity: i.quantity
        };
    });
      const order = new Order({
    user: {
      email: req.user.email,
      userId: req.user
    },
    products: products
  });
 return order.save();
  })
.then(result => {
  return req.user.clearCart();
})
.then(() => {
  res.redirect('/orders');
})
  .catch(err => console.log(err));
}

exports.getOrders = (req, res, next) => {
  Order.find({'user.userId': req.user._id})
  .then(orders => {
    res.render('shop/orders', {
      path: '/orders',
      pageTitle: 'Your Orders',
      orders: orders,
      // isAuthenticated: req.isLoggedIn
    });
  })
  .catch(err => console.log(err));
};

exports.getCheckout = (req, res, next) => {
    req.user.populate('cart.items.productId')
        .then(user => {
            res.render('shop/checkout', {
                path: '/checkout',
                pageTitle: 'Checkout',
                user: user
            });
        })
        .catch(err => next(err));
};

exports.getPersonalInformation = (req, res, next) => {
    if (!req.user) {
        return res.redirect('/login');
    }

    return res.render('shop/personalinf', {
        path: '/personal-information',
        pageTitle: 'Personal Information',
        user: req.user
    });
};