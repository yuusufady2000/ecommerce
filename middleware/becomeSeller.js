
module.exports = (req, res, next) => {
    if (!req.user) {
        req.flash('error', 'Please log in to continue.');
        return res.redirect('/login');
    }

    if (req.user.sellerStatus === 'approved') {
        req.flash('error', 'You are already an approved seller.');
        return res.redirect('/');
    }

    if (req.user.sellerStatus === 'suspended') {
        req.flash(
            'error',
            'You are currently suspended. You cannot submit another application. Please contact support for more information.'
        );
        return res.redirect('/');
    }

    if (req.user.sellerStatus === 'revoked') {
        req.flash(
            'error',
            'Your seller privileges have been revoked. You cannot submit another application. Please contact support for more information.'
        );
        return res.redirect('/');
    }

    return next();
};
