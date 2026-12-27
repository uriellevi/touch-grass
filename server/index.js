require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const teamsRouter = require('./routes/teams');
const playersRouter = require('./routes/players');
const refereesRouter = require('./routes/referees');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use('/api/teams', teamsRouter);
app.use('/api/players', playersRouter);
app.use('/api/referees', refereesRouter);

// נתיב בדיקה שהשרת חי
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    });
});

const PORT = process.env.PORT || 5000;

mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
        console.log('Connected to MongoDB Atlas');
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`);
        });
    })
    .catch((err) => {
        console.error('MongoDB connection error:', err.message);
        process.exit(1);
    });