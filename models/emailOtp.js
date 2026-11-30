const mongoose = require('mongoose');

const emailOtpSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true
    },
    otpHash: {
        type: String,
        required: true
    },
    expiresAt: {
        type: Date,
        required: true
    },
    verifiedUntil: {
        type: Date,
        default: null
    },
    attempts: {
        type: Number,
        default: 0
    },
    lastSentAt: {
        type: Date,
        default: null
    },
    sendAttempts: {
        type: Number,
        default: 0
    },
    sendWindowStartedAt: {
        type: Date,
        default: null
    },
    verifyBlockedUntil: {
        type: Date,
        default: null
    },
    sendBlockedUntil: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('EmailOtp', emailOtpSchema);