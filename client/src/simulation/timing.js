// כל הזמנים של הסימולציה, בשניות. כדי לשנות את הקצב משנים רק כאן.
// עם הערכים האלה משחק ממוצע נמשך בערך 2 דקות.
export const MATCH_MINUTES = 40

export const KICKOFF_SECONDS = 3 // לפני הדקה הראשונה
export const FINAL_SECONDS = 4 // אחרי שריקת הסיום
export const QUIET_MINUTE_SECONDS = 1.5 // דקה בלי אירוע

// כמה זמן מוצג כל אירוע. אם יש כמה אירועים באותה דקה, הם מוצגים אחד אחרי השני
export const EVENT_SECONDS = {
  goal: 9, // בניית ההתקפה, הבעיטה והחגיגה
  yellow_card: 5,
  red_card: 6,
  injury: 6,
  substitution: 5,
}
