require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const teamsRouter = require('./routes/teams');
const playersRouter = require('./routes/players');
const refereesRouter = require('./routes/referees');
const authRouter = require('./routes/auth');
const gamesRouter = require('./routes/games');
const statsRouter = require('./routes/stats');
const notesRouter = require('./routes/notes');
const squadRouter = require('./routes/squad');
const { runDueGames } = require('./services/gameRunner');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use('/api/teams', teamsRouter);
app.use('/api/players', playersRouter);
app.use('/api/referees', refereesRouter);
app.use('/api/auth', authRouter);
app.use('/api/games', gamesRouter);
app.use('/api/stats', statsRouter);
app.use('/api/notes', notesRouter);
app.use('/api/squad', squadRouter);

// נתיב בדיקה שהשרת חי
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    });
});

const PORT = process.env.PORT || 5000;

// כל דקה השרת מריץ את המשחקים שהגיע זמנם
const GAME_CHECK_INTERVAL_MS = 60 * 1000;
let checkingGames = false;
async function checkDueGames() {
    if (checkingGames) return;
    checkingGames = true;
    try {
        await runDueGames();
    } catch (err) {
        console.error('Error running games:', err.message);
    } finally {
        checkingGames = false;
    }
}

if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is missing in .env');
    process.exit(1);
}

mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
        console.log(`Connected to MongoDB (${mongoose.connection.host})`);
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
        checkDueGames();
        setInterval(checkDueGames, GAME_CHECK_INTERVAL_MS);
    })
    .catch((err) => {
        console.error('MongoDB connection error:', err.message);
        process.exit(1);
    });