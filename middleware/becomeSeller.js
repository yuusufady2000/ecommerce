module.exports =  (req, res, next) => {
    if (!req.user) {
        return res.redirect('/login');
    }

    if (req.user.sellerStatus !== 'approved') {
        req.flash('error', 'You must register as a seller to add products.');
        return res.redirect('/become-seller');
    }

    next()
}