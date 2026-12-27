const express = require('express');
const { Referee } = require('../models');

const router = express.Router();

// GET /api/referees — שליפת כל השופטים ממוינים לפי רמת קפדנות
router.get('/', async (req, res) => {
    try {
        const referees = await Referee.find().sort({ strictness: 1 });
        res.json(referees);
    } catch (err) {
        console.error('Error fetching referees:', err);
        res.status(500).json({ message: 'Failed to fetch referees' });
    }
});

module.exports = router;