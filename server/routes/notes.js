const express = require('express');
const mongoose = require('mongoose');
const { CoachNote, Player } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// כל הנתיבים כאן רק למאמן, וכל מאמן רואה רק את ההערות שלו
router.use(requireAuth, requireRole('coach'));

// GET /api/notes?playerId=<id> — ההערות של המאמן המחובר על שחקן, מהחדשה לישנה.
// בלי playerId מחזיר את כל ההערות שלו.
router.get('/', async (req, res) => {
    try {
        const filter = { coachId: req.user._id };
        const { playerId } = req.query;
        if (playerId) {
            if (!mongoose.isValidObjectId(playerId)) {
                return res.status(400).json({ message: 'Invalid player ID format' });
            }
            filter.playerId = playerId;
        }

        const notes = await CoachNote.find(filter).sort({ date: -1 });
        res.json(notes);
    } catch (err) {
        console.error('Error fetching notes:', err);
        res.status(500).json({ message: 'Failed to fetch notes' });
    }
});

// POST /api/notes — הוספת הערה. גוף: { playerId, text }
router.post('/', async (req, res) => {
    try {
        const { playerId, text } = req.body || {};
        if (!mongoose.isValidObjectId(playerId)) {
            return res.status(400).json({ message: 'Invalid player ID format' });
        }
        if (typeof text !== 'string' || !text.trim()) {
            return res.status(400).json({ message: 'Note text is required' });
        }
        if (!(await Player.exists({ _id: playerId }))) {
            return res.status(404).json({ message: 'Player not found' });
        }

        const note = await CoachNote.create({ coachId: req.user._id, playerId, text: text.trim() });
        res.status(201).json(note);
    } catch (err) {
        console.error('Error creating note:', err);
        res.status(500).json({ message: 'Failed to create note' });
    }
});

module.exports = router;
