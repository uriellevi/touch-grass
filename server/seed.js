require('dotenv').config();
const mongoose = require('mongoose');
const { Team, Player, Referee } = require('./models');

// פונקציית עזר להגרלת מספר שלם בטווח [min, max]
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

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
    { name: 'הפועל דשא', budget: 1020, playerIds: [] },
    { name: 'מכבי שכונה', budget: 930, playerIds: [] },
    { name: 'בית"ר אספלט', budget: 870, playerIds: [] },
    { name: 'בני יציע', budget: 780, playerIds: [] },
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


// יצירת 7 יכולות (1-100) מותאמות לעמדה + חישוב overall
function generateAbilities(position) {
    const isGK = position === 'GK';
    const isDEF = position === 'DEF';
    const isMID = position === 'MID';
    const isFWD = position === 'FWD';

    const abilities = {
        speed: isGK ? rand(25, 55) : rand(45, 92),
        passing: isMID ? rand(60, 95) : rand(40, 82),
        accuracy: isFWD ? rand(60, 95) : isMID ? rand(50, 85) : rand(25, 65),
        defense: isDEF ? rand(60, 95) : isMID ? rand(45, 80) : rand(20, 55),
        goalkeeping: isGK ? rand(65, 95) : rand(10, 30),
        stamina: rand(45, 92),
        aggression: isDEF ? rand(55, 92) : rand(30, 85),
    };

    // חישוב overall (ממוצע משוקלל לפי עמדה)
    let overall;
    if (isGK) {
        overall = Math.round(abilities.goalkeeping * 0.6 + abilities.stamina * 0.2 + abilities.passing * 0.2);
    } else if (isDEF) {
        overall = Math.round((abilities.defense * 2 + abilities.aggression + abilities.stamina + abilities.speed) / 5);
    } else if (isMID) {
        overall = Math.round((abilities.passing * 2 + abilities.stamina + abilities.speed + abilities.accuracy + abilities.defense) / 6);
    } else {
        overall = Math.round((abilities.accuracy * 2 + abilities.speed + abilities.passing + abilities.stamina) / 5);
    }

    return { abilities, overall };
}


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
        console.log('✅ Connected to MongoDB Atlas');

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