// Ready-made plans for the setup screen: a goal plus daily tasks in every UI language.
const PLAN_TEMPLATES = [
  {
    name: { de: "Sprache lernen", en: "Learn a language", ar: "تعلّم لغة" },
    goal: { de: "Eine neue Sprache sicher sprechen", en: "Speak a new language with confidence", ar: "التحدث بلغة جديدة بثقة" },
    tasks: [
      { title_de: "20 Vokabeln wiederholen", title_en: "Review 20 words", title_ar: "مراجعة 20 كلمة" },
      { title_de: "15 Minuten Podcast hören", title_en: "Listen to a podcast for 15 minutes", title_ar: "الاستماع إلى بودكاست 15 دقيقة" },
      { title_de: "Einen kurzen Artikel lesen", title_en: "Read a short article", title_ar: "قراءة مقال قصير" },
      { title_de: "5 eigene Sätze schreiben", title_en: "Write 5 sentences of my own", title_ar: "كتابة 5 جمل من عندي" },
    ],
  },
  {
    name: { de: "Fit werden", en: "Get fit", ar: "لياقة بدنية" },
    goal: { de: "Mehr Kraft und Ausdauer", en: "Build strength and stamina", ar: "زيادة القوة واللياقة" },
    tasks: [
      { title_de: "30 Minuten Bewegung", title_en: "Move for 30 minutes", title_ar: "حركة لمدة 30 دقيقة" },
      { title_de: "2 Liter Wasser trinken", title_en: "Drink 2 litres of water", title_ar: "شرب 2 لتر ماء" },
      { title_de: "10 Minuten dehnen", title_en: "Stretch for 10 minutes", title_ar: "تمارين إطالة 10 دقائق" },
      { title_de: "Vor 23 Uhr schlafen", title_en: "Be asleep by 11 pm", title_ar: "النوم قبل الساعة 11" },
    ],
  },
  {
    name: { de: "Programmieren", en: "Learn to code", ar: "تعلّم البرمجة" },
    goal: { de: "Mein erstes eigenes Projekt fertigstellen", en: "Finish my first project", ar: "إنهاء أول مشروع لي" },
    tasks: [
      { title_de: "Eine Stunde programmieren", title_en: "Code for one hour", title_ar: "البرمجة لمدة ساعة" },
      { title_de: "Ein neues Konzept lernen", title_en: "Learn one new concept", title_ar: "تعلّم مفهوم جديد" },
      { title_de: "Eine Übungsaufgabe lösen", title_en: "Solve one exercise", title_ar: "حل تمرين واحد" },
    ],
  },
  {
    name: { de: "Mehr lesen", en: "Read more", ar: "قراءة أكثر" },
    goal: { de: "10 Bücher in 100 Tagen", en: "10 books in 100 days", ar: "10 كتب في 100 يوم" },
    tasks: [
      { title_de: "20 Seiten lesen", title_en: "Read 20 pages", title_ar: "قراءة 20 صفحة" },
      { title_de: "Einen Gedanken notieren", title_en: "Write down one idea", title_ar: "تدوين فكرة واحدة" },
      { title_de: "Eine Stunde ohne Handy", title_en: "One hour without my phone", title_ar: "ساعة بدون هاتف" },
    ],
  },
];
