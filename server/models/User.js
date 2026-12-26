const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        username: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        passwordHash: {
            type: String,
            required: true,
        },
        role: {
            type: String,
            enum: ['coach', 'player'],
            required: true,
        },
        teamId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Team',
            default: null,
        },
        playerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Player',
            default: null,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);