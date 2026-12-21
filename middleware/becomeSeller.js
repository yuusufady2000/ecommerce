module.exports = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please log in to continue.');
        return res.redirect('/login');
    }

    if (req.user.sellerStatus !== 'approved') {
        req.flash('error', 'You must become  an approved seller.');
        return res.redirect('/');
    }

   
    next();
};