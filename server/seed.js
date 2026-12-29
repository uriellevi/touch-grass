require('dotenv').config();
const mongoose = require('mongoose');
const { Team, Player, Referee } = require('./models');

const { rand, generateAbilities } = require('./utils/playerGenerator');

// שמות ליצירת 80 שחקנים ייחודיים
const FIRST_NAMES = [
    'נועם', 'איתי', 'דניאל', 'עומר', 'אורי', 'יונתן', 'רועי', 'תומר', 'גיא', 'אלון',
    'עידו', 'יובל', 'ליאור', 'נדב', 'שחר', 'מאור', 'אדם', 'עמית', 'בר', 'זיו'
];
const LAST_NAMES = [
    'כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'דהן', 'אברהם', 'פרידמן', 'מלכה', 'אזולאי',
    'כץ', 'יוסף', 'עמר', 'אוחיון', 'חדד', 'גבאי', 'בן דוד', 'שפירא', 'חזן', 'אלבז'
];

// 4 הקבוצות ההתחלתיות לפי האפיון
const TEAMS_DATA = [
    { name: 'הפועל דשא', budget: 765, playerIds: [] },
    { name: 'מכבי שכונה', budget: 698, playerIds: [] },
    { name: 'בית"ר אספלט', budget: 653, playerIds: [] },
    { name: 'בני יציע', budget: 585, playerIds: [] },
];

// 6 שופטים עם רמות קפדנות מגוונות (1-10)
const REFEREES_DATA = [
    { name: 'משה השורק', strictness: 2 },
    { name: 'אבי "שחקו הלאה"', strictness: 4 },
    { name: 'דוד מאוזן', strictness: 5 },
    { name: 'רמי קפדן', strictness: 7 },
    { name: 'שמעון כרטיסים', strictness: 9 },
    { name: 'יעקב הברזל', strictness: 10 },
];


// יצירת מאגר של 80 שחקנים פנויים (חלוקה מאוזנת ל-4 קבוצות)
function generatePlayers() {
    const positionsPool = [
        ...Array(8).fill('GK'),   // 2 שוערים לכל קבוצה
        ...Array(26).fill('DEF'), // שחקני הגנה
        ...Array(26).fill('MID'), // קשרים
        ...Array(20).fill('FWD'), // חלוצים
    ]; // סה"כ 80 שחקנים

    const usedNames = new Set();
    const players = [];

    for (const position of positionsPool) {
        let name;
        do {
            name = `${FIRST_NAMES[rand(0, FIRST_NAMES.length - 1)]} ${LAST_NAMES[rand(0, LAST_NAMES.length - 1)]}`;
        } while (usedNames.has(name));
        usedNames.add(name);

        const { abilities, overall } = generateAbilities(position);

        players.push({
            name,
            position,
            abilities,
            overall,
            teamId: null,
            injuredGames: 0,
        });
    }

    return players;
}

async function seed() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log(`✅ Connected to MongoDB (${mongoose.connection.host})`);

        // ניקוי נתונים קיימים כדי למנוע כפילויות בהרצות חוזרות
        await Promise.all([
            Team.deleteMany({}),
            Player.deleteMany({}),
            Referee.deleteMany({}),
        ]);
        console.log('🧹 Cleared existing teams, players, and referees');

        // הכנסת הנתונים החדשים
        const teams = await Team.insertMany(TEAMS_DATA);
        const referees = await Referee.insertMany(REFEREES_DATA);
        const players = await Player.insertMany(generatePlayers());

        console.log(`⚽ Inserted ${teams.length} teams`);
        console.log(`🟨 Inserted ${referees.length} referees`);
        console.log(`🏃 Inserted ${players.length} free-agent players`);
        console.log('🎉 Seed completed successfully!');
    } catch (err) {
        console.error('❌ Seed failed:', err.message);
        process.exitCode = 1;
    } finally {
        await mongoose.connection.close();
        console.log('🔌 MongoDB connection closed');
    }
}

seed();