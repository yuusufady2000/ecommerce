const Product =  require('../models/product');

exports.getIndex = (req, res, next) => {
    const page = Number(req.query.page) || 1;
    const perPage = 30;

    Product.find()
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

}

exports.getAddProduct = (req,res,next) => {
    res.render('shop/add-product', {
          pageTitle: 'Add Products',
          path: '/add-product',
           successMessage: req.flash('success')[0] || null,
        errorMessage: req.flash('error')[0] || null,

        errors: []
    })
}

exports.getMyProduct = (req,res,next) => {

}

exports.getProfile = (req,res,next) => {
     if (!req.user) {
        return res.redirect('/login');
    }

    return res.render('shop/profile', {
        path: '/profile',
        pageTitle: 'Profile',
        user: req.user
    });
}