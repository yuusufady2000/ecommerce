module.exports = (req, res, next) => {
    if (!req.user) {
        return res.redirect('/login');
    }

    if (req.user.sellerStatus === 'approved') {
        req.flash('error', 'You are already an approved seller.');
        return res.redirect('/index');
    }

    if (req.user.sellerStatus === 'pending') {
        req.flash('error', 'Your seller application is pending approval.');
        return res.redirect('/index');
    }

    next();
};