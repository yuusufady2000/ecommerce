
const Admin = require('../models/admin');

exports.isAdmin = (req, res, next) => {
    if (!req.session.adminId) {
        return res.redirect('/admin/login');
    }

    Admin.findById(req.session.adminId)
        .then(admin => {
            if (!admin || admin.email !== process.env.ADMIN_EMAIL.toLowerCase()) {
                
                req.session.adminId = null;
                return res.redirect('/admin/login');
            }

            req.admin = admin;
            next();
        })
        .catch(err => next(err));
};
