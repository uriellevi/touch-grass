// איך הקריין האנגלי הוגה את השמות העבריים. הכתיב לפי הצליל, כדי שהקול יקרא נכון.
// שם שחסר כאן לא נשבר: שחקן נקרא לפי המספר שלו, וקבוצה לפי צבע החולצה.
const WORDS = {
  // שמות פרטיים
  נועם: 'Noam', איתי: 'Eetai', דניאל: 'Daniel', עומר: 'Omer', אורי: 'Oree', יונתן: 'Yonatan',
  רועי: 'Roee', תומר: 'Tomer', גיא: 'Guy', אלון: 'Alon', עידו: 'Eedo', יובל: 'Yuval',
  ליאור: 'Lee-or', נדב: 'Nadav', שחר: 'Shahar', מאור: 'Ma-or', אדם: 'Adam', עמית: 'Ameet',
  בר: 'Bar', זיו: 'Zeev', אוריאל: 'Uriel', אור: 'Or', דוד: 'David', משה: 'Moshe', יוסי: 'Yossi',
  אבי: 'Avi', רון: 'Ron', גל: 'Gal', טל: 'Tal', עדן: 'Eden', מיכאל: 'Michael', אריאל: 'Ariel',
  // שמות משפחה
  כהן: 'Cohen', לוי: 'Levi', מזרחי: 'Mizrahi', פרץ: 'Peretz', ביטון: 'Bitton', דהן: 'Dahan',
  אברהם: 'Avraham', פרידמן: 'Friedman', מלכה: 'Malka', אזולאי: 'Azulai', כץ: 'Katz', יוסף: 'Yosef',
  עמר: 'Amar', אוחיון: 'Ohayon', חדד: 'Hadad', גבאי: 'Gabbai', בן: 'Ben', שפירא: 'Shapira',
  חזן: 'Hazan', אלבז: 'Elbaz', חיון: 'Hayoon',
  // קבוצות
  הפועל: 'Hapoel', מכבי: 'Maccabi', 'בית"ר': 'Beitar', בני: 'Bnei', דשא: 'Desheh',
  שכונה: 'Shkhuna', אספלט: 'Asfalt', יציע: 'Yatzia',
}

const REFEREES = {
  'משה השורק': 'Moshe the Whistler',
  'אבי "שחקו הלאה"': 'Avi Play On',
  'דוד מאוזן': 'David Me-oozan',
  'רמי קפדן': 'Rami Kapdan',
  'שמעון כרטיסים': 'Shimon the Card Man',
  'יעקב הברזל': 'Iron Yaakov',
}

// מחזיר null אם אפילו מילה אחת לא מוכרת
export function toEnglish(name) {
  if (REFEREES[name]) return REFEREES[name]
  const words = name.trim().split(/\s+/).map((w) => (/[\u0590-\u05ff]/.test(w) ? WORDS[w] : w))
  return words.every(Boolean) ? words.join(' ') : null
}
