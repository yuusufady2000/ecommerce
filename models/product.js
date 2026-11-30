
const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const productSchema = new Schema({
    title: {
        type: String,
        required: true,
        trim: true
    },

    price: {
        type: Number,
        required: true,
        min: 0
    },

    description: {
        type: String,
        required: true,
        trim: true
    },

    imageUrl: {
        type: String,
        default: null
    },

    category: {
        type: String,
        required: true
    },

    subcategory: {
        type: String,
        required: true
    },

    brand: {
        type: String,
        trim: true,
        default: ''
    },

    condition: {
        type: String,
        enum: ['brand-new', 'used'],
        required: true
    },

    isNegotiable: {
        type: Boolean,
        default: false
    },

    phoneNumber: {
        type: String,
        required: true
    },

    attributes: {
        type: Map,
        of: Schema.Types.Mixed,
        default: {}
    },

    additionalFeatures: [{
        type: String,
        trim: true
    }],

    userId: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true
    }

}, {
    timestamps: true
});

module.exports = mongoose.model('Product', productSchema);
