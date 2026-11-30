
const bcrypt = require('bcryptjs');
const Admin = require('../models/admin');

const createAdmin = () => {
    const { ADMIN_NAME, ADMIN_USERNAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

    if (!ADMIN_NAME || !ADMIN_USERNAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
        return Promise.reject(new Error('Missing admin environment variables'));
    }

    return Admin.findOne({
        $or: [
            { email: ADMIN_EMAIL },
            { userName: ADMIN_USERNAME }
        ]
    })
    .then(existingAdmin => {
        if (existingAdmin) {
            console.log('Admin account already exists');
            return;
        }

        return bcrypt.hash(ADMIN_PASSWORD, 12)
            .then(hashedPassword => {
                const admin = new Admin({
                    name: ADMIN_NAME,
                    userName: ADMIN_USERNAME,
                    email: ADMIN_EMAIL,
                    password: hashedPassword
                });

                return admin.save();
            })
            .then(() => {
                console.log('Admin account created successfully');
            });
    });
};

module.exports = createAdmin;
