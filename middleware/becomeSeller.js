module.exports = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please log in to continue.');
        return res.redirect('/login');
    }

    if (req.user.sellerStatus === 'approved') {
        req.flash('error', 'You are already an approved seller.');
        return res.redirect('/');
    }

    if (req.user.sellerStatus === 'pending') {
        req.flash('error', 'Your seller application is pending approval.');
        return res.redirect('/');
    }

    if (req.user.sellerStatus === 'suspended') {
        req.flash('error', 'Your seller account is suspended. You can support contact for more info%5.');
        return res.redirect('/');
    }

    if (req.user.sellerStatus === 'revoked') {
        req.flash('error', 'Your seller privileges have been revoked.');
        return res.redirect('/');
    }

    next();
};