const mongoose = require('mongoose');

const playerStatSchema = new mongoose.Schema(
    {
        playerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Player',
            required: true,
        },
        gameId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Game',
            required: true,
        },
        minutes: {
            type: Number,
            default: 0,
            min: 0,
            max: 90,
        },
        goals: {
            type: Number,
            default: 0,
            min: 0,
        },
        assists: {
            type: Number,
            default: 0,
            min: 0,
        },
        cards: {
            yellow: { type: Number, default: 0, min: 0, max: 2 },
            red: { type: Number, default: 0, min: 0, max: 1 },
        },
        injured: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

// מוודא שלאותו שחקן תהיה רק שורת סטטיסטיקה אחת בכל משחק (כמו Composite Unique Key ב-SQL)
playerStatSchema.index({ playerId: 1, gameId: 1 }, { unique: true });

module.exports = mongoose.model('PlayerStat', playerStatSchema);