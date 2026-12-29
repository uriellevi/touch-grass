const mongoose = require('mongoose');

const lineupSchema = new mongoose.Schema(
    {
        starters: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Player',
            },
        ],
        bench: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'Player',
            },
        ],
    },
    { _id: false }
);

const eventSchema = new mongoose.Schema(
    {
        minute: {
            type: Number,
            required: true,
            min: 1,
            max: 90,
        },
        teamId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Team',
            required: true,
        },
        type: {
            type: String,
            enum: ['goal', 'yellow_card', 'red_card', 'injury', 'substitution'],
            required: true,
        },
        playerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Player',
            required: true,
        },
        relatedPlayerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Player',
            default: null, // למבשל בשער, או לשחקן שנכנס בחילוף
        },
    },
    { _id: false }
);

const TACTICS = ['attacking', 'balanced', 'defensive'];

const gameSchema = new mongoose.Schema(
    {
        homeTeam: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Team',
            required: true,
        },
        awayTeam: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Team',
            required: true,
        },
        round: {
            type: Number, // מספר המחזור בעונה
            required: true,
            min: 1,
            max: 6,
        },
        date: {
            type: Date,
            required: true,
        },
        refereeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Referee',
            required: true,
        },
        status: {
            type: String,
            enum: ['scheduled', 'finished'],
            default: 'scheduled',
        },
        score: {
            home: { type: Number, default: 0, min: 0 },
            away: { type: Number, default: 0, min: 0 },
        },
        lineups: {
            home: { type: lineupSchema, default: () => ({ starters: [], bench: [] }) },
            away: { type: lineupSchema, default: () => ({ starters: [], bench: [] }) },
        },
        tactics: {
            home: { type: String, enum: TACTICS, default: null },
            away: { type: String, enum: TACTICS, default: null },
        },
        events: [eventSchema],
        prediction: {
            homeWin: { type: Number, default: null },
            draw: { type: Number, default: null },
            awayWin: { type: Number, default: null },
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Game', gameSchema);