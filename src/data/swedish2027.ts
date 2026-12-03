interface LeaveOption {
  take: string;
  range: string;
  leave: number;
  off: number;
}

interface BreakAdvice {
  title: string;
  note: string;
  options: LeaveOption[];
  guide?: { href: string; label: string };
}

export const breaks2027: BreakAdvice[] = [
  {
    title: "Nyår 2026/27",
    note: "Nyårsdagen på fredagen och trettondedag jul på onsdagen delar upp ledigheten. Vill du börja redan på julafton lägger du till tre semesterdagar i december.",
    options: [
      { take: "4–5 och 7–8 januari", range: "31 december 2026–10 januari 2027", leave: 4, off: 11 },
      {
        take: "28–30 december samt 4–5 och 7–8 januari",
        range: "24 december 2026–10 januari 2027",
        leave: 7,
        off: 18,
      },
    ],
    guide: { href: "/sv-se/guides/nyar-2026-27-vart-resa-fran-sverige/", label: "Resor över nyår 2026/27" },
  },
  {
    title: "Trettondedag jul",
    note: "Om du bara vill ta två dagar ger början av veckan längst ledighet tack vare nyårsdagen.",
    options: [
      { take: "4–5 januari", range: "1–6 januari", leave: 2, off: 6 },
      { take: "7–8 januari", range: "6–10 januari", leave: 2, off: 5 },
    ],
  },
  {
    title: "Påsk",
    note: "Långfredagen till annandag påsk ger fyra lediga dagar. En arbetsvecka på endera sidan ger tio dagar i sträck. Välj veckan som passar med skolans påsklov.",
    options: [
      { take: "22–25 mars", range: "20–29 mars", leave: 4, off: 10 },
      { take: "30 mars–2 april", range: "26 mars–4 april", leave: 4, off: 10 },
      { take: "22–25 mars och 30 mars–2 april", range: "20 mars–4 april", leave: 8, off: 16 },
    ],
  },
  {
    title: "Kristi himmelsfärd",
    note: "Torsdagen den 6 maj ger en fyradagarshelg om du tar fredagen ledig. Med följande arbetsvecka också blir du ledig fram till pingstdagen.",
    options: [
      { take: "7 maj", range: "6–9 maj", leave: 1, off: 4 },
      { take: "7 och 10–14 maj", range: "6–16 maj", leave: 6, off: 11 },
    ],
    guide: { href: "/sv-se/guides/kristi-himmelfard-2027-klamdag/", label: "Resor vid Kristi himmelsfärd" },
  },
  {
    title: "Midsommar",
    note: "Midsommarafton infaller på en fredag. Om du har ledigt då räcker det att ta de fyra föregående arbetsdagarna.",
    options: [{ take: "21–24 juni", range: "19–27 juni", leave: 4, off: 9 }],
    guide: { href: "/sv-se/guides/midsommar-2027/", label: "Midsommarguiden" },
  },
  {
    title: "Fyra veckor på sommaren",
    note: "Om inget annat avtalats har du rätt till fyra sammanhängande semesterveckor under juni–augusti. Börja måndag 28 juni, så kan du gå på ledighet redan på midsommarafton.",
    options: [{ take: "28 juni–23 juli, på arbetsdagarna", range: "25 juni–25 juli", leave: 20, off: 31 }],
  },
  {
    title: "Jul och nyår 2027/28",
    note: "Både julafton och nyårsafton infaller på en fredag. Förläng ledigheten in i januari genom att ta tre dagar före trettondedag jul och fredagen efter.",
    options: [
      { take: "27–30 december", range: "24 december 2027–2 januari 2028", leave: 4, off: 10 },
      {
        take: "27–30 december samt 3–5 och 7 januari",
        range: "24 december 2027–9 januari 2028",
        leave: 8,
        off: 17,
      },
    ],
  },
];

export const schoolBreaks2027 = [
  {
    city: "Stockholm",
    source: "https://grundskola.stockholm/terminer-och-lov/",
    winter: "1–5 mars (vecka 9)",
    easter: "30 mars–2 april",
    ascension: "7 maj",
  },
  {
    city: "Göteborg",
    source: "https://goteborg.se/wps/portal/aktuelltarkiv?id=8c56b66d-3b2e-48a2-87d5-c57380c78409",
    winter: "15–19 februari (vecka 7)",
    easter: "26 mars–2 april",
    ascension: "7 maj",
  },
  {
    city: "Malmö",
    source:
      "https://malmo.se/Bo-och-leva/Utbildning-och-forskola/Grundskola/For-elever-och-vardnadshavare-i-grundskolan/Lasar-och-lov-i-grundskolan.html",
    winter: "22–26 februari (vecka 8)",
    easter: "22–28 mars",
    ascension: "7 maj",
  },
];
