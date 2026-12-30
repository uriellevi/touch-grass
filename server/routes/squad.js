const express = require('express');
const mongoose = require('mongoose');
const { requireAuth, requireRole } = require('../middleware/auth');
const { MarketError, getSquad, buyPlayer, releasePlayer } = require('../services/market');

const router = express.Router();

// כל הנתיבים כאן רק למאמן, ותמיד על הקבוצה שלו
router.use(requireAuth, requireRole('coach'));

const isId = (id) => typeof id === 'string' && mongoose.isValidObjectId(id);
const invalidId = (res) => res.status(400).json({ code: 'INVALID_PLAYER_ID', message: 'Invalid player ID format' });

function sendError(res, err, message) {
    if (err instanceof MarketError) {
        return res.status(err.status).json({ code: err.code, message: err.message });
    }
    console.error(`${message}:`, err);
    res.status(500).json({ message });
}

// GET /api/squad — הסגל של המאמן, התקציב שנשאר, והאם העונה התחילה
router.get('/', async (req, res) => {
    try {
        res.json(await getSquad(req.user.teamId));
    } catch (err) {
        sendError(res, err, 'Failed to fetch squad');
    }
});

// POST /api/squad/players — קניית שחקן פנוי. גוף: { playerId }. מחזיר את הסגל המעודכן
router.post('/players', async (req, res) => {
    try {
        const { playerId } = req.body || {};
        if (!isId(playerId)) return invalidId(res);
        res.status(201).json(await buyPlayer(req.user.teamId, playerId));
    } catch (err) {
        sendError(res, err, 'Failed to buy player');
    }
});

// DELETE /api/squad/players/:playerId — שחרור שחקן למאגר. מחזיר את הסגל המעודכן
router.delete('/players/:playerId', async (req, res) => {
    try {
        const { playerId } = req.params;
        if (!isId(playerId)) return invalidId(res);
        res.json(await releasePlayer(req.user.teamId, playerId));
    } catch (err) {
        sendError(res, err, 'Failed to release player');
    }
});

module.exports = router;
