// הגרלת יכולות לשחקן לפי עמדה. משמש גם את seed.js וגם את הרשמת שחקן.

// הגרלת מספר שלם בטווח [min, max]
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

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

module.exports = { rand, generateAbilities };
