const mongoose = require('mongoose');

const abilityField = {
    type: Number,
    required: true,
    min: 1,
    max: 100,
};

const playerSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        position: {
            type: String,
            enum: ['GK', 'DEF', 'MID', 'FWD'],
            required: true,
        },
        abilities: {
            speed: abilityField,       // מהירות
            passing: abilityField,     // מסירות
            accuracy: abilityField,    // דיוק
            defense: abilityField,     // הגנה
            goalkeeping: abilityField, // שוערות
            stamina: abilityField,     // סטמינה
            aggression: abilityField,  // אגרסיביות
        },
        overall: {
            type: Number,
            required: true,
            min: 1,
            max: 100,
        },
        teamId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Team',
            default: null,
        },
        injuredGames: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Player', playerSchema);