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
            res.render('shop/index', {
                pageTitle: 'Shop',
                path: '/index',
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
    })
}

