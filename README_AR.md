# MBZ Cup 2026 – Google Sheets CSV (Option B)

هذا مشروع جاهز للنشر على GitHub Pages ويعرض بيانات البطولة مباشرة من Google Sheets عبر CSV.

## المطلوب منك (خطوة واحدة)
1) افتح الملف: `assets/js/main.js`
2) غيّر قيمة:
`CSV_URL: "PUT_YOUR_PUBLISHED_CSV_URL_HERE"`
إلى رابط الـ CSV المنشور من Google Sheets (Publish to web) مثل:
`https://docs.google.com/spreadsheets/d/e/.../pub?output=csv`

## تنبيه
- يجب أن يكون Google Sheet منشور (Publish to web) وأن الرابط يحتوي `output=csv`.
- أسماء الأعمدة الموصى بها (كما في شيتك):
`match_code, group, round, date, time, team1, team2, score1, score2, referee1, referee2, commentator, player_of_match, scorers_team1, scorers_team2`

