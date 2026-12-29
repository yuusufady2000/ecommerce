
const mongoose = require('mongoose');
const Schema = mongoose.Schema;


const sellerApplicationSchema = new Schema({
    name: {
        type: String,
        trim: true
    },
    email: {
        type: String,
        lowercase: true,
        trim: true
    },
    phoneNumber: {
        type: String,
        trim: true
    },
    shopName: {
        type: String,
        trim: true
    },
    category: {
        type: String,
        trim: true
    },
    address: {
        type: String,
        trim: true
    },
    city: {
        type: String,
        trim: true
    },
    country: {
        type: String,
        trim: true
    }
}, {
    _id: false
});

const notificationSchema = new Schema({
    type: {
        type: String,
        enum: ['account', 'product'],
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    link: {
        type: String,
        default: ''
    },
    isRead: {
        type: Boolean,
        default: false
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

const userSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },

    userName: {
    type: String,
    required: true,
    trim: true,
    unique: true,
    index: true
},

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        index: true
    },

    phoneNumber: {
        type: String,
        required: true,
        trim: true
    },

    password: {
        type: String,
        required: true
    },

    activeSessionId: {
        type: String,
        default: null
    },

    cart: {
        items: [{
            productId: {
                type: Schema.Types.ObjectId,
                ref: 'Product',
                required: true
            },
            productImage: {
                type: String,
                default: ''
            },
            quantity: {
                type: Number,
                required: true
            },
            productname: {
                type: String,
                required: true
            }
        }]
    },

    notifications: {
        type: [notificationSchema],
        default: []
    },

    resetToken: String,
    resetExpire: Date,

    sellerStatus: {
        type: String,
        enum: ['none', 'pending', 'approved', 'rejected', 'suspended', 'revoked'],
        default: 'none'
    },

    sellerApplication: {
        type: sellerApplicationSchema,
        default: null
    }

}, {
    timestamps: true
});

userSchema.methods.suspendSellerStatus = function() {
    if (this.sellerStatus !== 'approved') {
        return Promise.reject(
            new Error('Only approved sellers can be suspended.')
        );
    }

    this.sellerStatus = 'suspended';

    return this.save();
};


userSchema.methods.reinstateSellerStatus = function() {
    if (this.sellerStatus !== 'suspended') {
        return Promise.reject(
            new Error('Only suspended sellers can be reinstated.')
        );
    }

    this.sellerStatus = 'approved';

    return this.save();
};


userSchema.methods.revokeSellerStatus = function() {
    this.sellerStatus = 'revoked';
    this.sellerApplication = null;
    return this.save();
}

// Add product to cart
userSchema.methods.addToCart = function(product) {
    const cartProductIndex = this.cart.items.findIndex(item => {
        return item.productId.toString() === product._id.toString();
    });

    const updatedCartItems = [...this.cart.items];

    if (cartProductIndex >= 0) {
        updatedCartItems[cartProductIndex].quantity += 1;
    } else {
        updatedCartItems.push({
            productId: product._id,
            productImage: product.imageUrl || '',
            productname: product.title,
            quantity: 1
        });
    }

    this.cart = {
        items: updatedCartItems
    };

    return this.save();
};

// Add notification to user
userSchema.methods.addNotification = function(notification) {
    this.notifications.unshift(notification);

    return this.save();
};

// Get unread notification count
userSchema.methods.getUnreadNotificationCount = function() {
    return this.notifications.filter(notification => {
        return !notification.isRead;
    }).length;
};


userSchema.methods.cartDeleteItem = function(productId) {
    const updatedCartItems = this.cart.items.filter(item => {
        if (!item.productId) {
            return false;
        }

        return item.productId.toString() !== productId.toString();
    });

    this.cart.items = updatedCartItems;

    return this.save();
};

userSchema.methods.clearCart = function() {
    this.cart = { items: [] };
    return this.save();
}

module.exports = mongoose.model('User', userSchema);
