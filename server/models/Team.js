const mongoose = require('mongoose');

const teamSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        coachId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
        budget: {
            type: Number,
            required: true,
            min: 0,
        },
        playerIds: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Player',
            },
        ],
    },
    { timestamps: true }
);

module.exports = mongoose.model('Team', teamSchema);