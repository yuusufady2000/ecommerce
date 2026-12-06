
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

const userSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    userName: {
        type: String,
        required: true,
        trim: true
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
      cart:{
    items: [{
      productId: {type: Schema.Types.ObjectId, ref: 'Product', required: true},
      productImage: {type: String, default: ''},
      quantity: {type: Number, required: true},
      productname: {type: String, required: true}
    }]
  },
    resetToken: String,
    resetExpire: Date,
    sellerStatus: {
        type: String,
        enum: ['none', 'pending', 'approved', 'rejected'],
        default: 'none'
    },
    sellerApplication: {
        type: sellerApplicationSchema,
        default: null
    }
}, {
    timestamps: true
});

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

module.exports = mongoose.model('User', userSchema);
