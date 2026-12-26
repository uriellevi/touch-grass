const mongoose = require('mongoose');

const refereeSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        strictness: {
            type: Number,
            required: true,
            min: 1,
            max: 10,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Referee', refereeSchema);