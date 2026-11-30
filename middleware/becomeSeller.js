module.exports =  (req, res, next) => {
    if (!req.user) {
        return res.redirect('/login');
    }

    if (req.user.sellerStatus !== 'approved') {
        return res.redirect('/become-seller');
    }

    next()
}