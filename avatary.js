// ===== Avatary (spoločné pre žiaka aj učiteľa) =====
// Tri druhy avatarov:
//  - voľné emoji: môže si ich vybrať každý hneď
//  - zvieratká úrovní a emoji odznaky (🥇 👑 ⭐): odomykajú sa
//  - kreslené postavičky (SVG nižšie): odomykajú sa úrovňami, úspechmi
//    a za každú lekciu na 5 ★ (postavička s menom podľa písmena lekcie)
// Čo žiak raz odomkne, má navždy.

// ----- Voľné emoji -----
const VOLNE_EMOJI = [
  "🐶", "🐱", "🐭", "🐹", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮",
  "🐷", "🐸", "🐵", "🐔", "🐧", "🐙", "🐳", "🐞", "🦋", "🐝",
  "😎", "🤠", "👻", "👽", "🌻", "🍕", "⚽", "🏀", "🎸", "🚀",
];

// ----- Spoločné kúsky kreslenia (viewBox 0 0 100 100, orezané do kruhu) -----
const PLET = "#f6cfa8";
const PLET_TMAVSIA = "#e3b388";

// Ramená (spodok obrázka)
const ramena = (farba) => `<path d="M14 104 Q16 78 50 76 Q84 78 86 104Z" fill="${farba}"/>`;
// Tvár: kruh, oči, úsmev, líčka
const tvar = ({ y = 52, plet = PLET, oci = true, usmev = true, lica = true } = {}) => `
  <circle cx="50" cy="${y}" r="21" fill="${plet}"/>
  ${oci ? `<circle cx="42" cy="${y - 2}" r="2.6" fill="#2b2b2b"/><circle cx="58" cy="${y - 2}" r="2.6" fill="#2b2b2b"/>` : ""}
  ${lica ? `<circle cx="37" cy="${y + 6}" r="3.2" fill="#f4a3a3" opacity=".6"/><circle cx="63" cy="${y + 6}" r="3.2" fill="#f4a3a3" opacity=".6"/>` : ""}
  ${usmev ? `<path d="M43 ${y + 7} Q50 ${y + 13} 57 ${y + 7}" stroke="#2b2b2b" stroke-width="2.2" fill="none" stroke-linecap="round"/>` : ""}`;
const hviezda = (x, y, r, farba) => {
  const b = [];
  for (let i = 0; i < 10; i++) {
    const uhol = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 === 0 ? r : r * 0.45;
    b.push(`${(x + d * Math.cos(uhol)).toFixed(1)},${(y + d * Math.sin(uhol)).toFixed(1)}`);
  }
  return `<polygon points="${b.join(" ")}" fill="${farba}"/>`;
};

// Vlasy (fáza 24): dlhé po stranách tváre (kreslia sa pred tvárou) a krátke navrchu
const dlheVlasy = (farba, y = 56) =>
  `<path d="M28 ${y - 8} Q14 ${y + 18} 26 ${y + 34} Q32 ${y + 24} 37 ${y + 2}Z" fill="${farba}"/>` +
  `<path d="M72 ${y - 8} Q86 ${y + 18} 74 ${y + 34} Q68 ${y + 24} 63 ${y + 2}Z" fill="${farba}"/>`;
const kratkeVlasy = (farba, y = 54) =>
  `<path d="M29 ${y - 2} Q28 ${y - 24} 50 ${y - 24} Q72 ${y - 24} 71 ${y - 2} Q64 ${y - 16} 50 ${y - 16} Q36 ${y - 16} 29 ${y - 2}Z" fill="${farba}"/>`;
const ofina = (farba, y = 54) =>
  `<path d="M30 ${y - 8} Q36 ${y - 22} 50 ${y - 20} Q64 ${y - 22} 70 ${y - 8} Q58 ${y - 14} 50 ${y - 12} Q42 ${y - 14} 30 ${y - 8}Z" fill="${farba}"/>`;

// Každá postavička: pozadie + obsah
const KRESBY = {
  // ===== Za lekcie na 5 ★ (meno podľa nového písmena lekcie) =====
  jednorozec: ["#e9e1ff", `
    <path d="M30 104 Q28 70 40 56 L64 56 Q74 76 72 104Z" fill="#ffffff" stroke="#d9d2ee" stroke-width="1.5"/>
    <ellipse cx="52" cy="50" rx="19" ry="17" fill="#ffffff" stroke="#d9d2ee" stroke-width="1.5"/>
    <ellipse cx="60" cy="60" rx="11" ry="8" fill="#ffe3ec"/>
    <circle cx="57" cy="59" r="1.4" fill="#c98aa0"/><circle cx="63" cy="59" r="1.4" fill="#c98aa0"/>
    <polygon points="47,34 52,8 57,34" fill="#ffd34d" stroke="#e6b422" stroke-width="1"/>
    <path d="M48.5 27 L55.5 25 M49.5 20 L54.5 18.5" stroke="#e6b422" stroke-width="1.2"/>
    <path d="M36 36 Q26 44 30 58 Q22 66 28 80" stroke="#ff7eb3" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M40 34 Q32 46 36 60 Q30 70 34 84" stroke="#7ec8ff" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M43 34 Q38 48 41 62" stroke="#a5e887" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="50" cy="46" r="2.6" fill="#2b2b2b"/>
    <path d="M60 36 L66 30 L66 40Z" fill="#ffffff" stroke="#d9d2ee" stroke-width="1.5"/>`],

  drak: ["#d8f5d0", `
    ${ramena("#4caf50")}
    <path d="M40 80 L44 72 L48 80 L52 72 L56 80 L60 72 L64 80" fill="#ffd54f"/>
    <polygon points="34,36 30,18 42,30" fill="#ff8a65"/><polygon points="66,36 70,18 58,30" fill="#ff8a65"/>
    <circle cx="50" cy="50" r="23" fill="#66bb6a"/>
    <ellipse cx="50" cy="60" rx="14" ry="9" fill="#a5d6a7"/>
    <circle cx="45" cy="58" r="1.6" fill="#2e7d32"/><circle cx="55" cy="58" r="1.6" fill="#2e7d32"/>
    <circle cx="41" cy="44" r="5" fill="#fff"/><circle cx="59" cy="44" r="5" fill="#fff"/>
    <circle cx="42" cy="45" r="2.6" fill="#2b2b2b"/><circle cx="58" cy="45" r="2.6" fill="#2b2b2b"/>
    <path d="M42 66 Q50 71 58 66" stroke="#2e7d32" stroke-width="2" fill="none" stroke-linecap="round"/>
    <polygon points="45,67 47,71 49,67.6" fill="#fff"/>
    <path d="M75 52 Q84 48 88 54 Q84 54 86 60 Q80 56 75 58Z" fill="#ff7043"/>`],

  snehuliak: ["#d6ecff", `
    <circle cx="50" cy="104" r="34" fill="#ffffff" stroke="#cfe0ef" stroke-width="1.5"/>
    <circle cx="50" cy="56" r="21" fill="#ffffff" stroke="#cfe0ef" stroke-width="1.5"/>
    <rect x="34" y="72" width="32" height="8" rx="4" fill="#e53935"/><rect x="58" y="76" width="8" height="18" rx="3" fill="#e53935"/>
    <circle cx="43" cy="52" r="2.6" fill="#2b2b2b"/><circle cx="57" cy="52" r="2.6" fill="#2b2b2b"/>
    <polygon points="50,56 66,59 50,61" fill="#ff8f00"/>
    <circle cx="43" cy="65" r="1.3" fill="#2b2b2b"/><circle cx="47" cy="67" r="1.3" fill="#2b2b2b"/><circle cx="53" cy="67" r="1.3" fill="#2b2b2b"/><circle cx="57" cy="65" r="1.3" fill="#2b2b2b"/>
    <rect x="30" y="34" width="40" height="5" rx="2" fill="#263238"/><rect x="36" y="14" width="28" height="22" rx="3" fill="#263238"/>
    <rect x="36" y="29" width="28" height="4" fill="#c62828"/>
    <circle cx="20" cy="20" r="2" fill="#fff"/><circle cx="82" cy="28" r="2.5" fill="#fff"/><circle cx="14" cy="48" r="1.6" fill="#fff"/><circle cx="86" cy="62" r="1.8" fill="#fff"/>`],

  astronautka: ["#1d2b5c", `
    ${hviezda(16, 18, 4, "#fff59d")}${hviezda(84, 26, 3, "#fff59d")}${hviezda(80, 80, 2.5, "#fff59d")}
    ${ramena("#eceff1")}
    <rect x="42" y="82" width="16" height="10" rx="2" fill="#90a4ae"/><circle cx="46" cy="87" r="1.6" fill="#e53935"/><circle cx="54" cy="87" r="1.6" fill="#43a047"/>
    <circle cx="50" cy="50" r="28" fill="#eceff1"/>
    <circle cx="50" cy="52" r="20" fill="#8ec5ff"/>
    ${tvar({ y: 53 })}
    <path d="M30 40 Q50 22 70 40" stroke="#ffffff" stroke-width="3" fill="none" opacity=".7"/>
    <path d="M33 48 Q36 36 46 33" stroke="#ffffff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>
    <line x1="72" y1="28" x2="80" y2="14" stroke="#90a4ae" stroke-width="2.5"/><circle cx="80" cy="13" r="3.5" fill="#e53935"/>`],

  hasic: ["#ffe0cc", `
    ${ramena("#37474f")}
    <path d="M30 82 L70 82 L66 92 L34 92Z" fill="#fdd835"/>
    ${tvar({ y: 56 })}
    <path d="M26 46 Q50 20 74 46 L80 48 L20 48Z" fill="#d32f2f"/>
    <rect x="18" y="45" width="64" height="6" rx="3" fill="#b71c1c"/>
    <path d="M50 24 L50 46" stroke="#b71c1c" stroke-width="3"/>
    <circle cx="50" cy="38" r="6" fill="#fdd835"/><text x="50" y="41" font-size="8" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#b71c1c">1</text>`],

  elf: ["#dff5e1", `
    ${ramena("#2e7d32")}
    <path d="M40 78 L50 90 L60 78" fill="#c62828"/>
    <path d="M30 52 L14 40 L31 60Z" fill="${PLET}"/><path d="M70 52 L86 40 L69 60Z" fill="${PLET}"/>
    ${tvar({ y: 56 })}
    <path d="M30 46 Q50 34 70 46 Q66 26 52 10 Q50 30 30 46Z" fill="#43a047"/>
    <circle cx="52" cy="10" r="4.5" fill="#fdd835"/>
    <path d="M30 46 Q50 38 70 46 L70 50 Q50 42 30 50Z" fill="#c62828"/>`],

  rytier: ["#e3e7f0", `
    ${ramena("#78909c")}
    <path d="M38 80 L50 92 L62 80" fill="#1565c0"/><path d="M47 84 L53 84" stroke="#fdd835" stroke-width="2"/>
    <path d="M28 62 Q26 28 50 26 Q74 28 72 62 Q72 76 50 78 Q28 76 28 62Z" fill="#b0bec5"/>
    <path d="M28 62 Q26 28 50 26 Q74 28 72 62" fill="none" stroke="#90a4ae" stroke-width="2"/>
    <rect x="34" y="48" width="32" height="5" rx="2" fill="#263238"/>
    <path d="M50 54 L50 74" stroke="#90a4ae" stroke-width="2"/>
    <circle cx="40" cy="63" r="1.3" fill="#78909c"/><circle cx="44" cy="67" r="1.3" fill="#78909c"/><circle cx="56" cy="67" r="1.3" fill="#78909c"/><circle cx="60" cy="63" r="1.3" fill="#78909c"/>
    <path d="M50 26 Q46 10 56 6 Q58 16 66 12 Q62 22 54 26Z" fill="#e53935"/>`],

  trpaslik: ["#fff3d6", `
    ${ramena("#1e88e5")}
    ${tvar({ y: 50, usmev: false })}
    <path d="M30 56 Q30 90 50 92 Q70 90 70 56 Q62 66 50 64 Q38 66 30 56Z" fill="#ffffff" stroke="#e0e0e0" stroke-width="1"/>
    <path d="M42 62 Q50 58 58 62" stroke="#bdbdbd" stroke-width="1.5" fill="none"/>
    <circle cx="50" cy="56" r="5" fill="#f4a3a3"/>
    <path d="M27 42 Q50 30 73 42 Q60 20 42 6 Q38 26 27 42Z" fill="#e53935"/>
    <path d="M27 42 Q50 34 73 42 L73 46 Q50 38 27 46Z" fill="#c62828"/>`],

  pirat: ["#d9f1ff", `
    ${ramena("#212121")}
    <path d="M30 86 L70 86" stroke="#fafafa" stroke-width="4"/><path d="M32 94 L68 94" stroke="#fafafa" stroke-width="4"/>
    ${tvar({ y: 54, oci: false })}
    <circle cx="58" cy="52" r="2.6" fill="#2b2b2b"/>
    <ellipse cx="42" cy="52" rx="6" ry="5" fill="#212121"/><path d="M30 44 L70 58" stroke="#212121" stroke-width="1.8"/>
    <path d="M28 44 Q50 22 72 44Z" fill="#d32f2f"/>
    <circle cx="40" cy="38" r="2" fill="#fff"/><circle cx="52" cy="34" r="2" fill="#fff"/><circle cx="62" cy="39" r="2" fill="#fff"/>
    <path d="M72 44 L82 40 L80 50Z" fill="#d32f2f"/>
    <circle cx="71" cy="60" r="3" fill="none" stroke="#fdd835" stroke-width="2"/>`],

  vila: ["#ffe4f3", `
    <ellipse cx="22" cy="66" rx="16" ry="22" fill="#b3e5fc" opacity=".8" transform="rotate(-20 22 66)"/>
    <ellipse cx="78" cy="66" rx="16" ry="22" fill="#b3e5fc" opacity=".8" transform="rotate(20 78 66)"/>
    ${ramena("#f48fb1")}
    <path d="M26 60 Q24 26 50 26 Q76 26 74 60 Q76 80 66 86 L66 56 L34 56 L34 86 Q24 80 26 60Z" fill="#ba68c8"/>
    ${tvar({ y: 54 })}
    <path d="M30 46 Q36 30 50 32 Q64 30 70 46 Q58 38 50 42 Q42 38 30 46Z" fill="#ba68c8"/>
    ${hviezda(50, 24, 6, "#fdd835")}
    <line x1="82" y1="96" x2="88" y2="72" stroke="#8d6e63" stroke-width="2.5"/>${hviezda(88, 70, 6, "#fdd835")}
    <circle cx="16" cy="26" r="1.8" fill="#fff"/><circle cx="78" cy="22" r="1.5" fill="#fff"/>`],

  ninja: ["#ffe9e9", `
    ${ramena("#212121")}
    <circle cx="50" cy="52" r="24" fill="#263238"/>
    <rect x="30" y="44" width="40" height="13" rx="6" fill="${PLET}"/>
    <path d="M37 49 L46 51" stroke="#2b2b2b" stroke-width="2" stroke-linecap="round"/><path d="M63 49 L54 51" stroke="#2b2b2b" stroke-width="2" stroke-linecap="round"/>
    <circle cx="42" cy="52" r="2.4" fill="#2b2b2b"/><circle cx="58" cy="52" r="2.4" fill="#2b2b2b"/>
    <rect x="26" y="36" width="48" height="6" rx="3" fill="#e53935"/>
    <path d="M74 38 Q84 34 90 42" stroke="#e53935" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M74 40 Q82 44 86 52" stroke="#e53935" stroke-width="4" fill="none" stroke-linecap="round"/>`],

  balerina: ["#fde7ee", `
    <path d="M14 104 Q16 80 50 78 Q84 80 86 104Z" fill="#f8bbd0"/>
    <path d="M20 92 Q35 80 50 86 Q65 80 80 92 Q65 88 50 94 Q35 88 20 92Z" fill="#fce4ec" stroke="#f48fb1" stroke-width="1"/>
    <circle cx="50" cy="22" r="11" fill="#6d4c41"/>
    <path d="M29 52 Q28 30 50 30 Q72 30 71 52 Q64 38 50 38 Q36 38 29 52Z" fill="#6d4c41"/>
    ${tvar({ y: 54 })}
    <path d="M36 36 L40 28 L45 34 L50 26 L55 34 L60 28 L64 36Z" fill="#cfd8dc" stroke="#90a4ae" stroke-width="1"/>
    <circle cx="50" cy="29" r="2" fill="#f06292"/>`],

  obor: ["#d7f0ff", `
    <ellipse cx="18" cy="24" rx="12" ry="6" fill="#fff"/><ellipse cx="84" cy="16" rx="10" ry="5" fill="#fff"/>
    <path d="M6 104 Q8 70 50 66 Q92 70 94 104Z" fill="#8d6e63"/>
    <circle cx="50" cy="56" r="34" fill="${PLET}"/>
    <path d="M30 44 L44 40" stroke="#5d4037" stroke-width="5" stroke-linecap="round"/><path d="M70 44 L56 40" stroke="#5d4037" stroke-width="5" stroke-linecap="round"/>
    <circle cx="38" cy="52" r="4" fill="#2b2b2b"/><circle cx="62" cy="52" r="4" fill="#2b2b2b"/>
    <ellipse cx="50" cy="62" rx="7" ry="5" fill="${PLET_TMAVSIA}"/>
    <path d="M36 74 Q50 84 64 74" stroke="#2b2b2b" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M26 30 Q50 6 74 30 Q60 22 50 24 Q40 22 26 30Z" fill="#5d4037"/>
    <text x="50" y="98" font-size="12" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#fff">ABC</text>`],

  carodejnica: ["#ede4ff", `
    ${ramena("#4a148c")}
    <path d="M28 58 Q24 76 32 86 L36 58Z" fill="#ff7043"/><path d="M72 58 Q76 76 68 86 L64 58Z" fill="#ff7043"/>
    ${tvar({ y: 56 })}
    <path d="M14 44 Q50 34 86 44 Q50 50 14 44Z" fill="#4a148c"/>
    <path d="M30 42 Q44 28 56 4 Q62 14 70 42Z" fill="#6a1b9a"/>
    <rect x="32" y="36" width="36" height="5" fill="#ab47bc"/><rect x="46" y="35" width="8" height="7" fill="none" stroke="#fdd835" stroke-width="1.6"/>
    ${hviezda(80, 72, 4, "#fdd835")}<path d="M60 70 Q60 62 66 60" stroke="#ab47bc" stroke-width="1" fill="none"/>`],

  dlhan: ["#fff4d6", `
    <rect x="42" y="38" width="16" height="70" fill="${PLET}"/>
    <path d="M42 54 L58 54 M42 66 L58 66 M42 78 L58 78 M42 90 L58 90" stroke="#26a69a" stroke-width="6"/>
    <circle cx="50" cy="26" r="15" fill="${PLET}"/>
    <circle cx="45" cy="25" r="2" fill="#2b2b2b"/><circle cx="55" cy="25" r="2" fill="#2b2b2b"/>
    <path d="M45 31 Q50 35 55 31" stroke="#2b2b2b" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M36 18 Q50 4 64 18 Q56 12 50 13 Q44 12 36 18Z" fill="#ffb300"/>
    <path d="M20 70 L20 50 M16 54 L20 48 L24 54" stroke="#90a4ae" stroke-width="2" fill="none"/>
    <path d="M80 70 L80 50 M76 54 L80 48 L84 54" stroke="#90a4ae" stroke-width="2" fill="none"/>`],

  kuzelnik: ["#e8eaf6", `
    ${ramena("#283593")}
    <path d="M40 78 L50 86 L60 78 L50 82Z" fill="#e53935"/>
    ${tvar({ y: 58, usmev: false })}
    <path d="M40 66 Q45 62 50 66 Q55 62 60 66 Q55 70 50 67 Q45 70 40 66Z" fill="#4e342e"/>
    <path d="M44 72 Q50 75 56 72" stroke="#2b2b2b" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <rect x="24" y="40" width="52" height="5" rx="2" fill="#212121"/>
    <rect x="33" y="16" width="34" height="26" rx="2" fill="#212121"/><rect x="33" y="34" width="34" height="5" fill="#e53935"/>
    <ellipse cx="44" cy="12" rx="4" ry="9" fill="#fff" stroke="#e0e0e0"/><ellipse cx="54" cy="12" rx="4" ry="9" fill="#fff" stroke="#e0e0e0"/>
    <line x1="74" y1="96" x2="88" y2="66" stroke="#212121" stroke-width="4"/><line x1="86" y1="70" x2="88" y2="66" stroke="#fff" stroke-width="4"/>
    ${hviezda(90, 60, 4, "#fdd835")}`],

  detektiv: ["#f3eadc", `
    ${ramena("#8d6e63")}
    <path d="M38 78 L50 92 L62 78" fill="#a1887f"/>
    ${tvar({ y: 56 })}
    <path d="M26 48 Q30 26 50 26 Q70 26 74 48Z" fill="#a1887f"/>
    <path d="M26 48 Q50 40 74 48" stroke="#795548" stroke-width="3" fill="none"/>
    <path d="M30 34 L74 48 M38 28 L72 40" stroke="#795548" stroke-width="1.2" opacity=".6"/>
    <circle cx="66" cy="66" r="11" fill="#e3f2fd" fill-opacity=".6" stroke="#5d4037" stroke-width="3"/>
    <circle cx="66" cy="66" r="4" fill="#2b2b2b"/>
    <line x1="74" y1="74" x2="86" y2="90" stroke="#5d4037" stroke-width="5" stroke-linecap="round"/>
    <text x="18" y="30" font-size="18" font-family="Arial" font-weight="bold" fill="#8d6e63">?</text>
    <text x="80" y="24" font-size="14" font-family="Arial" font-weight="bold" fill="#8d6e63">!</text>`],

  robot: ["#e0f7fa", `
    <rect x="22" y="80" width="56" height="30" rx="6" fill="#90a4ae"/>
    <rect x="34" y="84" width="32" height="12" rx="2" fill="#263238"/>
    <text x="50" y="94" font-size="10" text-anchor="middle" font-family="monospace" font-weight="bold" fill="#69f0ae">123</text>
    <rect x="44" y="70" width="12" height="12" fill="#78909c"/>
    <rect x="26" y="30" width="48" height="42" rx="8" fill="#b0bec5" stroke="#78909c" stroke-width="2"/>
    <circle cx="40" cy="48" r="7" fill="#263238"/><circle cx="60" cy="48" r="7" fill="#263238"/>
    <circle cx="40" cy="48" r="3.5" fill="#40c4ff"/><circle cx="60" cy="48" r="3.5" fill="#40c4ff"/>
    <rect x="38" y="60" width="24" height="5" rx="2" fill="#263238"/>
    <path d="M42 60 L42 65 M46 60 L46 65 M50 60 L50 65 M54 60 L54 65 M58 60 L58 65" stroke="#90a4ae" stroke-width="1"/>
    <line x1="50" y1="30" x2="50" y2="18" stroke="#78909c" stroke-width="3"/><circle cx="50" cy="16" r="4.5" fill="#ff5252"/>
    <rect x="20" y="44" width="6" height="10" rx="2" fill="#78909c"/><rect x="74" y="44" width="6" height="10" rx="2" fill="#78909c"/>`],

  // ===== Za úspechy =====
  skejtak: ["#fff0d9", `
    ${ramena("#43a047")}
    <g transform="rotate(18 80 74)">
      <rect x="75" y="50" width="10" height="46" rx="5" fill="#ff7043" stroke="#e64a19" stroke-width="1.5"/>
      <circle cx="73" cy="58" r="3.2" fill="#424242"/><circle cx="87" cy="58" r="3.2" fill="#424242"/>
      <circle cx="73" cy="88" r="3.2" fill="#424242"/><circle cx="87" cy="88" r="3.2" fill="#424242"/>
    </g>
    ${tvar({ y: 54 })}
    <path d="M29 48 Q30 28 50 28 Q70 28 71 48Z" fill="#1e88e5"/>
    <path d="M29 46 L14 50 Q16 44 30 42Z" fill="#1565c0"/>
    <circle cx="50" cy="29" r="2.5" fill="#1565c0"/>`],

  bezkyna: ["#e6f7ef", `
    ${ramena("#ff7043")}
    <rect x="38" y="80" width="24" height="16" rx="2" fill="#fff"/><text x="50" y="93" font-size="12" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#e53935">10</text>
    <path d="M68 40 Q84 44 82 66 Q76 56 70 52Z" fill="#8d6e63"/>
    <path d="M29 52 Q28 30 50 30 Q72 30 71 52 Q64 38 50 38 Q36 38 29 52Z" fill="#8d6e63"/>
    ${tvar({ y: 54 })}
    <rect x="28" y="38" width="44" height="6" rx="3" fill="#26c6da"/>
    <path d="M18 60 L8 60 M20 68 L6 68 M18 76 L10 76" stroke="#90a4ae" stroke-width="2" stroke-linecap="round"/>`],

  pilot: ["#dcefff", `
    <ellipse cx="80" cy="26" rx="12" ry="5" fill="#fff"/><ellipse cx="18" cy="70" rx="10" ry="4" fill="#fff"/>
    ${ramena("#6d4c41")}
    <path d="M30 80 Q50 92 74 78 L80 90 Q60 96 34 88Z" fill="#fafafa"/>
    ${tvar({ y: 56 })}
    <path d="M27 54 Q26 30 50 30 Q74 30 73 54 L68 54 Q66 40 50 40 Q34 40 32 54Z" fill="#795548"/>
    <path d="M27 54 L24 66 L32 62Z" fill="#795548"/><path d="M73 54 L76 66 L68 62Z" fill="#795548"/>
    <circle cx="41" cy="38" r="7" fill="#b3e5fc" stroke="#5d4037" stroke-width="2.5"/><circle cx="59" cy="38" r="7" fill="#b3e5fc" stroke="#5d4037" stroke-width="2.5"/>
    <path d="M48 38 L52 38" stroke="#5d4037" stroke-width="2.5"/>`],

  pretekar: ["#f1f1f1", `
    <path d="M0 0 H10 V10 H0Z M20 0 H30 V10 H20Z M10 10 H20 V20 H10Z M0 20 H10 V30 H0Z M70 0 H80 V10 H70Z M90 0 H100 V10 H90Z M80 10 H90 V20 H80Z M90 20 H100 V30 H90Z" fill="#bdbdbd"/>
    ${ramena("#d32f2f")}
    <text x="50" y="96" font-size="13" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#fff">1</text>
    <path d="M24 56 Q22 24 50 24 Q78 24 76 56 Q76 76 50 78 Q24 76 24 56Z" fill="#d32f2f"/>
    <path d="M47 24 L53 24 L53 78 L47 78Z" fill="#fff"/>
    <path d="M30 46 Q50 38 72 46 L72 60 Q50 66 30 60Z" fill="#263238"/>
    <path d="M36 48 Q48 44 60 47" stroke="#80deea" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>`],

  superhrdina: ["#fff3c4", `
    <path d="M14 104 L20 70 Q50 60 80 70 L86 104Z" fill="#e53935"/>
    ${ramena("#1e88e5")}
    <path d="M38 82 L62 82 L58 96 L50 100 L42 96Z" fill="#fdd835"/>
    <text x="50" y="94" font-size="10" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#1565c0">10</text>
    ${tvar({ y: 52, oci: false })}
    <path d="M30 48 Q40 42 50 47 Q60 42 70 48 L68 56 Q60 52 50 55 Q40 52 32 56Z" fill="#e53935"/>
    <circle cx="42" cy="50" r="2.4" fill="#fff"/><circle cx="58" cy="50" r="2.4" fill="#fff"/>
    <path d="M30 44 Q30 28 50 28 Q70 28 70 44 Q60 34 50 38 Q40 34 30 44Z" fill="#263238"/>`],

  sampion: ["#fff8e1", `
    <rect x="10" y="16" width="5" height="5" fill="#e53935" transform="rotate(20 12 18)"/><rect x="82" y="22" width="5" height="5" fill="#1e88e5" transform="rotate(-25 84 24)"/>
    <rect x="18" y="40" width="4" height="4" fill="#43a047"/><rect x="80" y="50" width="4" height="4" fill="#ab47bc"/>
    ${ramena("#3949ab")}
    ${tvar({ y: 44 })}
    <path d="M29 40 Q30 22 50 22 Q70 22 71 40 Q62 30 50 31 Q38 30 29 40Z" fill="#4e342e"/>
    <path d="M36 70 L64 70 Q64 90 50 90 Q36 90 36 70Z" fill="#fdd835" stroke="#f9a825" stroke-width="1.5"/>
    <path d="M36 74 Q26 74 28 82 Q30 86 38 84" stroke="#fdd835" stroke-width="3" fill="none"/>
    <path d="M64 74 Q74 74 72 82 Q70 86 62 84" stroke="#fdd835" stroke-width="3" fill="none"/>
    <rect x="46" y="90" width="8" height="6" fill="#f9a825"/><rect x="40" y="95" width="20" height="5" rx="1" fill="#6d4c41"/>
    ${hviezda(50, 79, 5, "#fff59d")}`],

  kral: ["#fde8d0", `
    <path d="M14 104 Q16 76 50 74 Q84 76 86 104Z" fill="#c62828"/>
    <path d="M30 78 Q50 72 70 78 L70 86 Q50 80 30 86Z" fill="#fff"/>
    <circle cx="38" cy="81" r="1.4" fill="#212121"/><circle cx="50" cy="78" r="1.4" fill="#212121"/><circle cx="62" cy="81" r="1.4" fill="#212121"/>
    ${tvar({ y: 52, usmev: false })}
    <path d="M30 56 Q32 80 50 80 Q68 80 70 56 Q62 64 50 64 Q38 64 30 56Z" fill="#8d6e63"/>
    <path d="M44 62 Q50 66 56 62" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M30 36 L32 18 L41 28 L50 14 L59 28 L68 18 L70 36Z" fill="#fdd835" stroke="#f9a825" stroke-width="1.5"/>
    <circle cx="50" cy="28" r="3" fill="#e53935"/><circle cx="38" cy="31" r="2" fill="#1e88e5"/><circle cx="62" cy="31" r="2" fill="#1e88e5"/>`],

  kralovna: ["#f3e5f5", `
    <path d="M14 104 Q16 76 50 74 Q84 76 86 104Z" fill="#7b1fa2"/>
    <path d="M38 76 L50 90 L62 76" fill="#ce93d8"/>
    <path d="M26 56 Q22 30 50 28 Q78 30 74 56 Q78 78 70 86 L66 56 L34 56 L30 86 Q22 78 26 56Z" fill="#ffca28"/>
    ${tvar({ y: 54 })}
    <path d="M30 46 Q36 32 50 34 Q64 32 70 46 Q58 40 50 42 Q42 40 30 46Z" fill="#ffca28"/>
    <path d="M34 34 L36 20 L43 28 L50 16 L57 28 L64 20 L66 34Z" fill="#fdd835" stroke="#f9a825" stroke-width="1.5"/>
    <circle cx="50" cy="27" r="2.6" fill="#ec407a"/>`],

  hviezdar: ["#16204a", `
    ${hviezda(14, 16, 3.5, "#fff59d")}${hviezda(30, 8, 2.5, "#fff59d")}${hviezda(86, 14, 4, "#fff59d")}${hviezda(78, 40, 2.5, "#fff59d")}${hviezda(12, 50, 2.5, "#fff59d")}
    ${ramena("#3949ab")}
    ${hviezda(36, 90, 3, "#fdd835")}${hviezda(62, 94, 3, "#fdd835")}
    ${tvar({ y: 56 })}
    <path d="M28 48 Q50 36 72 48 Q64 26 50 12 Q38 26 28 48Z" fill="#3949ab"/>
    ${hviezda(48, 34, 4, "#fdd835")}${hviezda(58, 24, 2.5, "#fdd835")}
    <path d="M68 76 L90 60" stroke="#b0bec5" stroke-width="7" stroke-linecap="round"/><path d="M88 61 L94 57" stroke="#78909c" stroke-width="9" stroke-linecap="round"/>`],

  knihomol: ["#fff6e0", `
    <path d="M10 104 L10 78 Q30 72 50 80 Q70 72 90 78 L90 104Z" fill="#fff"/>
    <path d="M10 78 Q30 72 50 80 L50 104 L10 104Z" fill="#fafafa" stroke="#bcaaa4" stroke-width="1.5"/>
    <path d="M50 80 Q70 72 90 78 L90 104 L50 104Z" fill="#fafafa" stroke="#bcaaa4" stroke-width="1.5"/>
    <path d="M16 86 L42 88 M16 92 L42 94 M58 88 L84 86 M58 94 L84 92" stroke="#d7ccc8" stroke-width="1.5"/>
    <path d="M26 84 Q24 60 40 56 Q50 54 56 42" stroke="#8bc34a" stroke-width="16" fill="none" stroke-linecap="round"/>
    <path d="M26 84 Q24 60 40 56 Q50 54 56 42" stroke="#9ccc65" stroke-width="10" fill="none" stroke-linecap="round" stroke-dasharray="3 5"/>
    <circle cx="60" cy="38" r="16" fill="#8bc34a"/>
    <circle cx="54" cy="36" r="6" fill="#fff" stroke="#3e2723" stroke-width="2"/><circle cx="68" cy="36" r="6" fill="#fff" stroke="#3e2723" stroke-width="2"/>
    <path d="M60 36 L62 36" stroke="#3e2723" stroke-width="2"/>
    <circle cx="55" cy="37" r="2.2" fill="#2b2b2b"/><circle cx="67" cy="37" r="2.2" fill="#2b2b2b"/>
    <path d="M55 46 Q61 50 67 46" stroke="#33691e" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M58 22 Q56 14 50 14 M64 22 Q66 14 72 14" stroke="#33691e" stroke-width="1.8" fill="none"/>`],

  // ===== Fáza 24: druhá postavička do páru (chlapec / dievča) =====
  astronaut: ["#14324a", `
    ${hviezda(14, 20, 3.5, "#fff59d")}${hviezda(22, 70, 2.5, "#fff59d")}
    <circle cx="84" cy="78" r="9" fill="#ff8a65"/><ellipse cx="84" cy="78" rx="15" ry="4" fill="none" stroke="#ffcc80" stroke-width="2" transform="rotate(-20 84 78)"/>
    ${ramena("#eceff1")}
    <rect x="42" y="82" width="16" height="10" rx="2" fill="#90a4ae"/><rect x="45" y="85" width="10" height="4" rx="1" fill="#29b6f6"/>
    <circle cx="50" cy="50" r="28" fill="#eceff1"/>
    <circle cx="50" cy="52" r="20" fill="#8ec5ff"/>
    ${tvar({ y: 53 })}
    <path d="M31 48 Q32 33 50 33 Q68 33 69 48 Q62 41 56 43 Q50 38 44 43 Q38 41 31 48Z" fill="#5d4037"/>
    <path d="M33 48 Q36 36 46 33" stroke="#ffffff" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>
    <line x1="28" y1="28" x2="20" y2="14" stroke="#90a4ae" stroke-width="2.5"/><circle cx="20" cy="13" r="3.5" fill="#29b6f6"/>`],

  hasicka: ["#ffe0cc", `
    ${ramena("#37474f")}
    <path d="M30 82 L70 82 L66 92 L34 92Z" fill="#fdd835"/>
    ${dlheVlasy("#a1572b", 56)}
    ${tvar({ y: 56 })}
    <path d="M26 46 Q50 20 74 46 L80 48 L20 48Z" fill="#d32f2f"/>
    <rect x="18" y="45" width="64" height="6" rx="3" fill="#b71c1c"/>
    <path d="M50 24 L50 46" stroke="#b71c1c" stroke-width="3"/>
    <circle cx="50" cy="38" r="6" fill="#fdd835"/><text x="50" y="41" font-size="8" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#b71c1c">1</text>`],

  rytierka: ["#efe3f5", `
    ${ramena("#78909c")}
    <path d="M38 80 L50 92 L62 80" fill="#8e24aa"/><path d="M47 84 L53 84" stroke="#fdd835" stroke-width="2"/>
    ${dlheVlasy("#f9a825", 56)}
    ${tvar({ y: 56 })}
    <path d="M27 54 Q26 28 50 28 Q74 28 73 54 L68 54 Q66 40 50 40 Q34 40 32 54Z" fill="#b0bec5" stroke="#90a4ae" stroke-width="2"/>
    <circle cx="36" cy="44" r="1.3" fill="#78909c"/><circle cx="64" cy="44" r="1.3" fill="#78909c"/>
    <path d="M50 28 Q46 12 56 8 Q58 18 66 14 Q62 24 54 28Z" fill="#ec407a"/>`],

  piratka: ["#d9f1ff", `
    ${ramena("#212121")}
    <path d="M30 86 L70 86" stroke="#fafafa" stroke-width="4"/><path d="M32 94 L68 94" stroke="#fafafa" stroke-width="4"/>
    ${dlheVlasy("#4e342e", 52)}
    ${tvar({ y: 54, oci: false })}
    <circle cx="58" cy="52" r="2.6" fill="#2b2b2b"/>
    <ellipse cx="42" cy="52" rx="6" ry="5" fill="#212121"/><path d="M30 44 L70 58" stroke="#212121" stroke-width="1.8"/>
    <path d="M28 44 Q50 22 72 44Z" fill="#1565c0"/>
    <circle cx="40" cy="38" r="2" fill="#fff"/><circle cx="52" cy="34" r="2" fill="#fff"/><circle cx="62" cy="39" r="2" fill="#fff"/>
    <path d="M72 44 L82 40 L80 50Z" fill="#1565c0"/>
    <circle cx="71" cy="62" r="3" fill="none" stroke="#fdd835" stroke-width="2"/>`],

  skriatok: ["#e3f6dc", `
    <ellipse cx="22" cy="66" rx="14" ry="20" fill="#c5e1a5" opacity=".9" transform="rotate(-20 22 66)"/>
    <ellipse cx="78" cy="66" rx="14" ry="20" fill="#c5e1a5" opacity=".9" transform="rotate(20 78 66)"/>
    ${ramena("#66bb6a")}
    <path d="M40 78 L50 88 L60 78" fill="#a1887f"/>
    <polygon points="30,52 16,42 31,61" fill="${PLET}"/><polygon points="70,52 84,42 69,61" fill="${PLET}"/>
    ${kratkeVlasy("#8d6e63", 54)}
    ${tvar({ y: 54 })}
    <path d="M28 44 Q34 20 56 12 Q50 26 72 44 Q50 36 28 44Z" fill="#43a047"/>
    <path d="M55 14 Q46 28 40 42" stroke="#2e7d32" stroke-width="1.5" fill="none"/>
    <ellipse cx="84" cy="22" rx="5" ry="6" fill="#a1887f"/><path d="M78 18 Q84 12 90 18Z" fill="#6d4c41"/>`],

  tanecnik: ["#e8e3ff", `
    <text x="14" y="30" font-size="16" font-family="Arial" fill="#7e57c2">♪</text>
    <text x="78" y="24" font-size="14" font-family="Arial" fill="#ec407a">♫</text>
    <text x="84" y="64" font-size="12" font-family="Arial" fill="#26a69a">♪</text>
    ${ramena("#5e35b1")}
    <path d="M38 76 L50 88 L62 76 L50 80Z" fill="#fff"/>
    ${kratkeVlasy("#3e2723", 54)}
    ${tvar({ y: 54 })}
    <path d="M30 42 Q50 30 70 42" stroke="#ec407a" stroke-width="4" fill="none" stroke-linecap="round"/>`],

  carodejnik: ["#e3eaff", `
    ${ramena("#1a237e")}
    ${hviezda(38, 88, 3, "#fdd835")}${hviezda(62, 92, 2.5, "#fdd835")}
    ${kratkeVlasy("#6d4c41", 56)}
    ${tvar({ y: 56 })}
    <path d="M14 44 Q50 34 86 44 Q50 50 14 44Z" fill="#1a237e"/>
    <path d="M30 42 Q46 26 44 4 Q58 16 70 42Z" fill="#283593"/>
    ${hviezda(50, 30, 3.5, "#fdd835")}${hviezda(56, 18, 2.5, "#fdd835")}
    <line x1="74" y1="96" x2="86" y2="66" stroke="#8d6e63" stroke-width="3.5" stroke-linecap="round"/>
    ${hviezda(88, 62, 5, "#fdd835")}<circle cx="80" cy="56" r="1.4" fill="#fff59d"/><circle cx="92" cy="72" r="1.2" fill="#fff59d"/>`],

  kuzelnicka: ["#fce4ec", `
    ${ramena("#ad1457")}
    <path d="M40 78 L50 86 L60 78 L50 82Z" fill="#fdd835"/>
    ${dlheVlasy("#ffb300", 58)}
    ${tvar({ y: 58 })}
    <rect x="24" y="40" width="52" height="5" rx="2" fill="#4a148c"/>
    <rect x="33" y="16" width="34" height="26" rx="2" fill="#4a148c"/><rect x="33" y="34" width="34" height="5" fill="#fdd835"/>
    <ellipse cx="44" cy="12" rx="4" ry="9" fill="#fff" stroke="#e0e0e0"/><ellipse cx="54" cy="12" rx="4" ry="9" fill="#fff" stroke="#e0e0e0"/>
    <line x1="74" y1="96" x2="88" y2="66" stroke="#212121" stroke-width="4"/><line x1="86" y1="70" x2="88" y2="66" stroke="#fff" stroke-width="4"/>
    ${hviezda(90, 60, 4, "#fdd835")}`],

  detektivka: ["#f3eadc", `
    ${ramena("#6d4c41")}
    <path d="M38 78 L50 92 L62 78" fill="#a1887f"/>
    ${dlheVlasy("#c62828", 54)}
    ${tvar({ y: 56 })}
    <path d="M26 48 Q30 26 50 26 Q70 26 74 48Z" fill="#558b2f"/>
    <path d="M26 48 Q50 40 74 48" stroke="#33691e" stroke-width="3" fill="none"/>
    <circle cx="66" cy="66" r="11" fill="#e3f2fd" fill-opacity=".6" stroke="#5d4037" stroke-width="3"/>
    <circle cx="66" cy="66" r="4" fill="#2b2b2b"/>
    <line x1="74" y1="74" x2="86" y2="90" stroke="#5d4037" stroke-width="5" stroke-linecap="round"/>
    <text x="18" y="30" font-size="18" font-family="Arial" font-weight="bold" fill="#8d6e63">?</text>
    <text x="80" y="24" font-size="14" font-family="Arial" font-weight="bold" fill="#8d6e63">!</text>`],

  skejtacka: ["#fde8f1", `
    ${ramena("#7e57c2")}
    <g transform="rotate(-18 20 74)">
      <rect x="15" y="50" width="10" height="46" rx="5" fill="#26c6da" stroke="#0097a7" stroke-width="1.5"/>
      <circle cx="13" cy="58" r="3.2" fill="#424242"/><circle cx="27" cy="58" r="3.2" fill="#424242"/>
      <circle cx="13" cy="88" r="3.2" fill="#424242"/><circle cx="27" cy="88" r="3.2" fill="#424242"/>
    </g>
    <path d="M68 40 Q86 42 84 66 Q78 56 70 52Z" fill="#8d6e63"/>
    ${tvar({ y: 54 })}
    <path d="M29 48 Q30 28 50 28 Q70 28 71 48Z" fill="#ec407a"/>
    <path d="M71 46 L86 50 Q84 44 70 42Z" fill="#c2185b"/>
    <circle cx="50" cy="29" r="2.5" fill="#c2185b"/>`],

  bezec: ["#e6f7ef", `
    ${ramena("#1e88e5")}
    <rect x="38" y="80" width="24" height="16" rx="2" fill="#fff"/><text x="50" y="93" font-size="12" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#1565c0">7</text>
    ${kratkeVlasy("#4e342e", 54)}
    ${tvar({ y: 54 })}
    <rect x="28" y="38" width="44" height="6" rx="3" fill="#ffca28"/>
    <path d="M18 60 L8 60 M20 68 L6 68 M18 76 L10 76" stroke="#90a4ae" stroke-width="2" stroke-linecap="round"/>`],

  letec: ["#dcefff", `
    <ellipse cx="80" cy="26" rx="12" ry="5" fill="#fff"/><ellipse cx="18" cy="70" rx="10" ry="4" fill="#fff"/>
    ${ramena("#1a237e")}
    <path d="M40 76 L50 86 L60 76 L50 80Z" fill="#fff"/><path d="M48 80 L52 80 L51 92 L49 92Z" fill="#1a237e"/>
    <path d="M30 88 L40 86 L44 88 L40 90Z M70 88 L60 86 L56 88 L60 90Z" fill="#fdd835"/>
    ${kratkeVlasy("#3e2723", 56)}
    ${tvar({ y: 56 })}
    <path d="M27 42 Q50 24 73 42 L73 46 L27 46Z" fill="#1a237e"/>
    <path d="M32 46 L68 46 Q64 52 50 52 Q36 52 32 46Z" fill="#111"/>
    <circle cx="50" cy="38" r="3.5" fill="#fdd835"/>`],

  pretekarka: ["#f1f1f1", `
    <path d="M0 0 H10 V10 H0Z M20 0 H30 V10 H20Z M10 10 H20 V20 H10Z M0 20 H10 V30 H0Z M70 0 H80 V10 H70Z M90 0 H100 V10 H90Z M80 10 H90 V20 H80Z M90 20 H100 V30 H90Z" fill="#bdbdbd"/>
    <path d="M24 60 Q14 80 24 96 L34 74Z" fill="#ffb300"/><path d="M76 60 Q86 80 76 96 L66 74Z" fill="#ffb300"/>
    ${ramena("#8e24aa")}
    <text x="50" y="96" font-size="13" text-anchor="middle" font-family="Arial" font-weight="bold" fill="#fff">1</text>
    <path d="M24 56 Q22 24 50 24 Q78 24 76 56 Q76 76 50 78 Q24 76 24 56Z" fill="#8e24aa"/>
    <path d="M47 24 L53 24 L53 78 L47 78Z" fill="#fff"/>
    <path d="M30 46 Q50 38 72 46 L72 60 Q50 66 30 60Z" fill="#263238"/>
    <path d="M36 48 Q48 44 60 47" stroke="#f48fb1" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>`],

  superhrdinka: ["#e9f6ff", `
    <path d="M14 104 L20 70 Q50 60 80 70 L86 104Z" fill="#ec407a"/>
    ${ramena("#8e24aa")}
    <path d="M38 82 L62 82 L58 96 L50 100 L42 96Z" fill="#fdd835"/>
    ${hviezda(50, 90, 6, "#8e24aa")}
    ${dlheVlasy("#263238", 52)}
    ${tvar({ y: 52, oci: false })}
    <path d="M30 48 Q40 42 50 47 Q60 42 70 48 L68 56 Q60 52 50 55 Q40 52 32 56Z" fill="#ec407a"/>
    <circle cx="42" cy="50" r="2.4" fill="#fff"/><circle cx="58" cy="50" r="2.4" fill="#fff"/>
    <path d="M30 44 Q30 28 50 28 Q70 28 70 44 Q60 34 50 38 Q40 34 30 44Z" fill="#263238"/>`],

  sampionka: ["#fff8e1", `
    <rect x="10" y="16" width="5" height="5" fill="#e53935" transform="rotate(20 12 18)"/><rect x="82" y="22" width="5" height="5" fill="#1e88e5" transform="rotate(-25 84 24)"/>
    <rect x="18" y="40" width="4" height="4" fill="#43a047"/><rect x="80" y="50" width="4" height="4" fill="#ab47bc"/>
    ${ramena("#d81b60")}
    ${dlheVlasy("#4e342e", 44)}
    ${tvar({ y: 44 })}
    <path d="M29 40 Q30 22 50 22 Q70 22 71 40 Q62 30 50 31 Q38 30 29 40Z" fill="#4e342e"/>
    <circle cx="66" cy="27" r="4" fill="#ec407a"/>
    <path d="M36 70 L64 70 Q64 90 50 90 Q36 90 36 70Z" fill="#fdd835" stroke="#f9a825" stroke-width="1.5"/>
    <path d="M36 74 Q26 74 28 82 Q30 86 38 84" stroke="#fdd835" stroke-width="3" fill="none"/>
    <path d="M64 74 Q74 74 72 82 Q70 86 62 84" stroke="#fdd835" stroke-width="3" fill="none"/>
    <rect x="46" y="90" width="8" height="6" fill="#f9a825"/><rect x="40" y="95" width="20" height="5" rx="1" fill="#6d4c41"/>
    ${hviezda(50, 79, 5, "#fff59d")}`],

  cisar: ["#fff3e0", `
    <path d="M14 104 Q16 76 50 74 Q84 76 86 104Z" fill="#4a148c"/>
    <path d="M30 78 Q50 72 70 78 L70 84 Q50 78 30 84Z" fill="#fdd835"/>
    <circle cx="50" cy="90" r="4" fill="#fdd835"/><circle cx="50" cy="90" r="1.8" fill="#e53935"/>
    ${kratkeVlasy("#5d4037", 54)}
    ${tvar({ y: 54 })}
    <g fill="#9ccc65" stroke="#689f38" stroke-width=".8">
      <ellipse cx="31" cy="46" rx="3" ry="6" transform="rotate(-30 31 46)"/><ellipse cx="33" cy="38" rx="3" ry="6" transform="rotate(-50 33 38)"/>
      <ellipse cx="38" cy="32" rx="3" ry="6" transform="rotate(-70 38 32)"/><ellipse cx="45" cy="29" rx="3" ry="5.5" transform="rotate(-85 45 29)"/>
      <ellipse cx="69" cy="46" rx="3" ry="6" transform="rotate(30 69 46)"/><ellipse cx="67" cy="38" rx="3" ry="6" transform="rotate(50 67 38)"/>
      <ellipse cx="62" cy="32" rx="3" ry="6" transform="rotate(70 62 32)"/><ellipse cx="55" cy="29" rx="3" ry="5.5" transform="rotate(85 55 29)"/>
    </g>
    <circle cx="50" cy="29" r="2.2" fill="#fdd835"/>`],

  cisarovna: ["#e0f2f1", `
    <path d="M14 104 Q16 76 50 74 Q84 76 86 104Z" fill="#00897b"/>
    <path d="M38 76 L50 88 L62 76" fill="#fdd835"/>
    <path d="M26 56 Q22 30 50 28 Q78 30 74 56 Q78 78 70 86 L66 56 L34 56 L30 86 Q22 78 26 56Z" fill="#3e2723"/>
    <circle cx="50" cy="24" r="9" fill="#3e2723"/>
    ${tvar({ y: 54 })}
    ${ofina("#3e2723", 54)}
    <path d="M36 37 Q50 27 64 37 L61 40 Q50 32 39 40Z" fill="#fdd835" stroke="#f9a825" stroke-width="1"/>
    <circle cx="50" cy="31" r="2.4" fill="#26c6da"/><circle cx="42" cy="35" r="1.4" fill="#ec407a"/><circle cx="58" cy="35" r="1.4" fill="#ec407a"/>`],

  hviezdarka: ["#16204a", `
    ${hviezda(14, 16, 3.5, "#fff59d")}${hviezda(30, 8, 2.5, "#fff59d")}${hviezda(86, 14, 4, "#fff59d")}${hviezda(78, 40, 2.5, "#fff59d")}${hviezda(12, 50, 2.5, "#fff59d")}
    ${ramena("#5e35b1")}
    ${hviezda(36, 90, 3, "#fdd835")}${hviezda(62, 94, 3, "#fdd835")}
    ${dlheVlasy("#ff8a65", 56)}
    ${tvar({ y: 56 })}
    <path d="M28 48 Q50 36 72 48 Q64 26 50 12 Q38 26 28 48Z" fill="#5e35b1"/>
    ${hviezda(48, 34, 4, "#fdd835")}${hviezda(58, 24, 2.5, "#fdd835")}
    <path d="M68 76 L90 60" stroke="#b0bec5" stroke-width="7" stroke-linecap="round"/><path d="M88 61 L94 57" stroke="#78909c" stroke-width="9" stroke-linecap="round"/>`],


  // ===== Fáza 26: vytrvalosť a precvičovanie =====
  medaila_bronz: ["#f6ebe0", `
    <path d="M28 0 L46 42 L38 46 L16 0Z" fill="#1e88e5"/><path d="M72 0 L54 42 L62 46 L84 0Z" fill="#e53935"/>
    <path d="M28 0 L33 0 L48 38 L44 40Z" fill="#fff" opacity=".5"/>
    <circle cx="50" cy="64" r="27" fill="#cd7f32" stroke="#8d5524" stroke-width="4"/>
    <circle cx="50" cy="64" r="19" fill="#e3a468" stroke="#8d5524" stroke-width="1.5" stroke-dasharray="2 3"/>
    ${hviezda(50, 65, 13, "#8d5524")}${hviezda(50, 64, 11, "#cd7f32")}
    <path d="M32 50 Q38 42 48 40" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>`],
  medaila_striebro: ["#eef1f5", `
    <path d="M28 0 L46 42 L38 46 L16 0Z" fill="#1e88e5"/><path d="M72 0 L54 42 L62 46 L84 0Z" fill="#e53935"/>
    <path d="M28 0 L33 0 L48 38 L44 40Z" fill="#fff" opacity=".5"/>
    <circle cx="50" cy="64" r="27" fill="#c3c8d0" stroke="#7d858f" stroke-width="4"/>
    <circle cx="50" cy="64" r="19" fill="#e6e9ee" stroke="#7d858f" stroke-width="1.5" stroke-dasharray="2 3"/>
    ${hviezda(50, 65, 13, "#7d858f")}${hviezda(50, 64, 11, "#c3c8d0")}
    <path d="M32 50 Q38 42 48 40" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>`],
  medaila_zlato: ["#fff8e1", `
    <path d="M28 0 L46 42 L38 46 L16 0Z" fill="#1e88e5"/><path d="M72 0 L54 42 L62 46 L84 0Z" fill="#e53935"/>
    <path d="M28 0 L33 0 L48 38 L44 40Z" fill="#fff" opacity=".5"/>
    <circle cx="50" cy="64" r="27" fill="#f9c623" stroke="#b88600" stroke-width="4"/>
    <circle cx="50" cy="64" r="19" fill="#ffe38a" stroke="#b88600" stroke-width="1.5" stroke-dasharray="2 3"/>
    ${hviezda(50, 65, 13, "#b88600")}${hviezda(50, 64, 11, "#f9c623")}
    <path d="M32 50 Q38 42 48 40" stroke="#fff" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>`],

  jednotka: ["#fff3cd", `
    <rect x="16" y="10" width="68" height="82" rx="4" fill="#fffdf5" stroke="#e0c070" stroke-width="2"/>
    <rect x="22" y="16" width="56" height="70" rx="2" fill="none" stroke="#f2dca0" stroke-width="1.5"/>
    <path d="M30 24 H70 M34 30 H66" stroke="#d7c49a" stroke-width="2" stroke-linecap="round"/>
    <text x="50" y="80" font-size="56" text-anchor="middle" font-family="Georgia, serif" font-weight="bold" fill="#f9c623" stroke="#b88600" stroke-width="2">1</text>
    <path d="M70 80 L66 98 L72 94 L76 99 L77 82Z" fill="#e53935"/>
    <circle cx="74" cy="78" r="9" fill="#e53935" stroke="#b71c1c" stroke-width="1.5"/>
    ${hviezda(74, 78, 5, "#fdd835")}`],

  mechanik: ["#e3f2fd", `
    ${ramena("#1565c0")}
    <path d="M38 76 L38 100 M62 76 L62 100" stroke="#0d47a1" stroke-width="5"/>
    <rect x="44" y="86" width="12" height="8" rx="1" fill="#0d47a1"/>
    ${kratkeVlasy("#5d4037", 56)}
    ${tvar({ y: 56 })}
    <ellipse cx="60" cy="64" rx="4" ry="2.5" fill="#455a64" opacity=".35"/>
    <path d="M27 46 Q30 26 50 26 Q70 26 73 46Z" fill="#e53935"/>
    <path d="M70 44 L86 46 Q84 40 70 40Z" fill="#b71c1c"/>
    <g transform="rotate(-30 84 76)">
      <rect x="81" y="66" width="6" height="30" rx="2" fill="#90a4ae"/>
      <path d="M77 58 Q84 50 91 58 L88 62 L86 57 L82 57 L80 62Z" fill="#90a4ae"/>
    </g>`],

  mechanicka: ["#fff3e0", `
    ${ramena("#ef6c00")}
    <path d="M38 76 L38 100 M62 76 L62 100" stroke="#e65100" stroke-width="5"/>
    <rect x="44" y="86" width="12" height="8" rx="1" fill="#e65100"/>
    ${dlheVlasy("#3e2723", 56)}
    ${tvar({ y: 56 })}
    <ellipse cx="41" cy="64" rx="4" ry="2.5" fill="#455a64" opacity=".35"/>
    <path d="M27 46 Q30 28 50 28 Q70 28 73 46 Q50 38 27 46Z" fill="#e53935"/>
    <circle cx="40" cy="38" r="2" fill="#fff"/><circle cx="52" cy="34" r="2" fill="#fff"/><circle cx="63" cy="39" r="2" fill="#fff"/>
    <path d="M71 40 Q82 34 84 42 Q78 44 72 46Z" fill="#e53935"/>
    <g transform="rotate(30 18 78)">
      <rect x="15" y="60" width="6" height="16" rx="2" fill="#fdd835"/>
      <rect x="17" y="76" width="2.5" height="20" fill="#90a4ae"/>
    </g>`],


  // ===== Fáza 27: tajné avatary =====
  sixseven: ["#ede7f6", `
    <path d="M30 86 Q20 82 16 70" stroke="#7e57c2" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M70 86 Q80 86 84 80" stroke="#7e57c2" stroke-width="9" fill="none" stroke-linecap="round"/>
    ${ramena("#7e57c2")}
    <ellipse cx="14" cy="66" rx="8" ry="3.5" fill="${PLET}"/>
    <ellipse cx="86" cy="77" rx="8" ry="3.5" fill="${PLET}"/>
    <text x="14" y="58" font-size="20" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" fill="#ff7043">6</text>
    <text x="86" y="69" font-size="20" text-anchor="middle" font-family="Arial, sans-serif" font-weight="900" fill="#26a69a">7</text>
    <path d="M4 60 L4 70 M24 60 L24 70" stroke="#b39ddb" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M76 71 L76 81 M96 71 L96 81" stroke="#b39ddb" stroke-width="1.5" stroke-linecap="round"/>
    ${tvar({ y: 50, usmev: false })}
    ${kratkeVlasy("#3e2723", 50)}
    <path d="M37 41 Q42 37 46 40 M54 39 Q58 35 63 38" stroke="#3e2723" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M43 59 Q47 61 50 59 Q54 57 58 60" stroke="#2b2b2b" stroke-width="2.2" fill="none" stroke-linecap="round"/>`],

};

// Kreslená postavička ako SVG (s kruhovým orezom); id kvôli jedinečnému orezu na stránke
let pocitadloKresieb = 0;
function svgPostavicky(kluc) {
  const [pozadie, obsah] = KRESBY[kluc];
  const id = "orez" + ++pocitadloKresieb;
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img">
    <defs><clipPath id="${id}"><circle cx="50" cy="50" r="50"/></clipPath></defs>
    <g clip-path="url(#${id})"><rect width="100" height="100" fill="${pozadie}"/>${obsah}</g></svg>`;
}

// ----- Zoznam odomykateľných avatarov a za čo sa dajú získať -----
// Postavičky za lekcie: meno podľa nového písmena lekcie
const POSTAVICKY_LEKCII = [
  { lekcia: 1, kluc: "jednorozec", nazov: "Jednorožec", pismeno: "J" },
  { lekcia: 2, kluc: "drak", nazov: "Drak", pismeno: "D" },
  { lekcia: 3, kluc: "snehuliak", nazov: "Snehuliak", pismeno: "S" },
  { lekcia: 4, kluc: "astronautka", nazov: "Astronautka", pismeno: "A", par: { kluc: "astronaut", nazov: "Astronaut" } },
  { lekcia: 5, kluc: "hasic", nazov: "Hasič", pismeno: "H", par: { kluc: "hasicka", nazov: "Hasička" } },
  { lekcia: 6, kluc: "elf", nazov: "Elf", pismeno: "E" },
  { lekcia: 7, kluc: "rytier", nazov: "Rytier", pismeno: "R", par: { kluc: "rytierka", nazov: "Rytierka" } },
  { lekcia: 8, kluc: "trpaslik", nazov: "Trpaslík", pismeno: "T" },
  { lekcia: 9, kluc: "pirat", nazov: "Pirát", pismeno: "P", par: { kluc: "piratka", nazov: "Pirátka" } },
  { lekcia: 10, kluc: "vila", nazov: "Víla", pismeno: "V", par: { kluc: "skriatok", nazov: "Lesný škriatok" } },
  { lekcia: 11, kluc: "ninja", nazov: "Ninja", pismeno: "N" },
  { lekcia: 12, kluc: "balerina", nazov: "Balerína", pismeno: "B", par: { kluc: "tanecnik", nazov: "Tanečník" } },
  { lekcia: 13, kluc: "obor", nazov: "Obor", pismeno: "Shift – veľké písmená" },
  { lekcia: 14, kluc: "carodejnica", nazov: "Čarodejnica", pismeno: "Č", par: { kluc: "carodejnik", nazov: "Čarodejník" } },
  { lekcia: 15, kluc: "dlhan", nazov: "Dlhán", pismeno: "dĺžne" },
  { lekcia: 16, kluc: "kuzelnik", nazov: "Kúzelník", pismeno: "Ú", par: { kluc: "kuzelnicka", nazov: "Kúzelníčka" } },
  { lekcia: 17, kluc: "detektiv", nazov: "Detektív", pismeno: "? ! :", par: { kluc: "detektivka", nazov: "Detektívka" } },
  { lekcia: 18, kluc: "robot", nazov: "Robot", pismeno: "čísla" },
];

// Postavičky a emoji odznaky za úspechy
// Fáza 24: postavičky sú v pároch (chlapec aj dievča) – za tú istú vec sa odomknú obe.
// zviera = avatar za úroveň (podmienku a „chýba ti“ vypočítame z nastavenia úrovní)
const AVATARY_ZA_USPECHY = [
  { kluc: "skejtak", nazov: "Skejťák", zviera: "zajko" },
  { kluc: "skejtacka", nazov: "Skejťáčka", zviera: "zajko" },
  { kluc: "bezec", nazov: "Bežec", zviera: "liska" },
  { kluc: "bezkyna", nazov: "Bežkyňa", zviera: "liska" },
  { kluc: "letec", nazov: "Pilot", zviera: "kon" },
  { kluc: "pilot", nazov: "Pilotka", zviera: "kon" },
  { kluc: "pretekar", nazov: "Pretekár", zviera: "gepard" },
  { kluc: "pretekarka", nazov: "Pretekárka", zviera: "gepard" },
  { kluc: "superhrdina", nazov: "Superhrdina", zviera: "sokol" },
  { kluc: "superhrdinka", nazov: "Superhrdinka", zviera: "sokol" },
  { kluc: "sampion", nazov: "Šampión", za: "1. miesto v triede (lekcia alebo test)" },
  { kluc: "sampionka", nazov: "Šampiónka", za: "1. miesto v triede (lekcia alebo test)" },
  { kluc: "kral", nazov: "Kráľ", za: "rekord školy v lekcii" },
  { kluc: "kralovna", nazov: "Kráľovná", za: "rekord školy v lekcii" },
  { kluc: "cisar", nazov: "Cisár", za: "rekord školy v teste rýchlosti" },
  { kluc: "cisarovna", nazov: "Cisárovná", za: "rekord školy v teste rýchlosti" },
  { kluc: "hviezdar", nazov: "Hviezdár", za: "všetky lekcie tohto roka splnené" },
  { kluc: "hviezdarka", nazov: "Hviezdárka", za: "všetky lekcie tohto roka splnené" },
  { kluc: "knihomol", nazov: "Knihomoľ", za: "celá kniha dopísaná" },
];
const EMOJI_ZA_USPECHY = [
  { id: "o:zlato", emoji: "🥇", nazov: "Zlatá medaila", za: "1. miesto v triede (lekcia alebo test)" },
  { id: "o:koruna", emoji: "👑", nazov: "Koruna", za: "rekord školy (lekcia alebo test)" },
  { id: "o:hviezda", emoji: "⭐", nazov: "Hviezda", za: "všetky lekcie tohto roka splnené" },
];

// Fáza 27: tajné avatary (v katalógu len ❓, kým ich žiak nezíska)
const TAJNE_AVATARY = [
  { id: "p:sixseven", kresba: "sixseven", nazov: "Six Seven", za: "presnosť presne 67 % v teste alebo v lekcii" },
];

// Fáza 26: za vytrvalosť (to isté cvičenie lekcie zopakované N-krát) a za precvičovanie
const AVATARY_ZA_VYTRVALOST = [
  { id: "o:zemiak", emoji: "🥔", nazov: "Zemiaková medaila", za: "to isté cvičenie 5-krát" },
  { id: "p:medaila_bronz", kresba: "medaila_bronz", nazov: "Bronzová medaila", za: "to isté cvičenie 10-krát" },
  { id: "p:medaila_striebro", kresba: "medaila_striebro", nazov: "Strieborná medaila", za: "to isté cvičenie 25-krát" },
  { id: "p:medaila_zlato", kresba: "medaila_zlato", nazov: "Zlatá medaila za vytrvalosť", za: "to isté cvičenie 50-krát" },
  { id: "p:jednotka", kresba: "jednotka", nazov: "Zlatá jednotka", za: "to isté cvičenie 100-krát – vďaka tvojej vytrvalosti máš 1 z informatiky" },
  { id: "o:terc", emoji: "🎯", nazov: "Terč", za: "prvé precvičovanie problémových kláves" },
  { id: "p:mechanik", kresba: "mechanik", nazov: "Mechanik", za: "10 precvičovaní problémových kláves s presnosťou aspoň 95 %" },
  { id: "p:mechanicka", kresba: "mechanicka", nazov: "Mechanička", za: "10 precvičovaní problémových kláves s presnosťou aspoň 95 %" },
];

// ===== Katalóg všetkých avatarov (výber u žiaka aj u učiteľa) =====
// Každá položka: { id, nazov, za (null = voľný), emoji alebo kresba,
//                  od (len pri avataroch za úroveň: potrebná rýchlosť v slovách/min) }
// nast = nastavenie úrovní (urovne.js), kvôli názvom zvieratiek
function katalogAvatarov(nast) {
  const uroven = (zviera) => nast.urovne.find((u) => u.zviera === zviera);
  return [
    {
      nadpis: "Voľné", popis: "Môžeš si ich vybrať hneď.",
      polozky: VOLNE_EMOJI.map((e) => ({ id: "e:" + e, nazov: "", za: null, emoji: e })),
    },
    {
      nadpis: "Zvieratká úrovní", popis: "Úroveň odomkne svoje zvieratko aj všetky nižšie.",
      polozky: nast.urovne.map((u) => ({
        id: "z:" + u.zviera, nazov: u.nazov, emoji: u.emoji, od: u.od,
        za: u.od > 0 ? `${u.od} slov/min` : "hneď na začiatku",
      })),
    },
    {
      nadpis: "Odznaky", popis: "Za výnimočné úspechy.",
      polozky: EMOJI_ZA_USPECHY.map((o) => ({ id: o.id, nazov: o.nazov, za: o.za, emoji: o.emoji })),
    },
    {
      nadpis: "Za vytrvalosť a precvičovanie", popis: "Za opakovanie toho istého cvičenia a za precvičovanie problémových kláves (Moje výsledky).",
      polozky: AVATARY_ZA_VYTRVALOST.map((a) => ({ ...a })),
    },
    {
      // Fáza 27: kým ich žiak nezíska, vidí len ❓ – bez mena a bez vysvetlenia
      nadpis: "Secret Avatars", popis: "Tajné avatary. Za čo sú? To musíš zistiť sám. 🤫",
      polozky: TAJNE_AVATARY.map((a) => ({ ...a, tajny: true })),
    },
    {
      nadpis: "Postavičky za úspechy", popis: "Za vyššie úrovne, prvé miesta, rekordy a dopísané knihy.",
      polozky: AVATARY_ZA_USPECHY.map((p) => {
        // Pri úrovniach ukážeme aktuálny názov úrovne a rýchlosť z nastavenia učiteľa
        const u = p.zviera ? uroven(p.zviera) : null;
        const za = u ? `úroveň ${u.emoji} ${u.nazov} – ${u.od} slov/min` : p.za;
        return { id: "p:" + p.kluc, nazov: p.nazov, za, kresba: p.kluc, od: u ? u.od : undefined };
      }),
    },
    {
      nadpis: "Postavičky za lekcie", popis: "Za lekciu na 5 ★ – všetky jej cvičenia na 100 %. Pri niektorých lekciách získaš dvojicu a vyberieš si.",
      polozky: POSTAVICKY_LEKCII.flatMap((p) => [p, ...(p.par ? [{ ...p.par, lekcia: p.lekcia }] : [])])
        .map((p) => ({ id: "p:" + p.kluc, nazov: p.nazov, za: `lekcia ${p.lekcia} na 5 ★`, kresba: p.kluc })),
    },
  ];
}

const ODZNAKY = { zlato: "🥇", koruna: "👑", hviezda: "⭐", zemiak: "🥔", terc: "🎯" };
const FARBY_PISMEN = ["#5c6bc0", "#26a69a", "#ef6c00", "#ab47bc", "#43a047", "#e53935", "#00838f", "#8d6e63"];

// Kruh s avatarom: emoji, kreslená postavička, alebo prvé písmeno mena (bez avatara)
function prvokAvatara(avatar, meno, velkost = 32) {
  const kruh = document.createElement("span");
  kruh.className = "avatar-kruh";
  kruh.style.width = kruh.style.height = velkost + "px";
  kruh.style.fontSize = Math.round(velkost * 0.62) + "px";
  const [druh, hodnota] = typeof avatar === "string" ? [avatar.slice(0, 1), avatar.slice(2)] : [null, null];
  if (druh === "p" && KRESBY[hodnota]) {
    kruh.innerHTML = svgPostavicky(hodnota);
  } else if (druh === "e" || (druh === "z" && EMOJI_ZVIERAT[hodnota]) || (druh === "o" && ODZNAKY[hodnota])) {
    kruh.textContent = druh === "e" ? hodnota : druh === "z" ? EMOJI_ZVIERAT[hodnota] : ODZNAKY[hodnota];
  } else {
    // Bez avatara: farebný krúžok s prvým písmenom mena (farba podľa mena, vždy rovnaká)
    const text = (meno || "?").trim() || "?";
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)) % 997;
    kruh.classList.add("pismeno");
    kruh.style.background = FARBY_PISMEN[h % FARBY_PISMEN.length];
    kruh.style.fontSize = Math.round(velkost * 0.5) + "px";
    kruh.textContent = Array.from(text)[0].toUpperCase();
  }
  return kruh;
}

// Meno s malým avatarom pred ním (do tabuliek)
function menoSAvatarom(meno, avatar, velkost = 24, menoPreKruh = meno) {
  const span = document.createElement("span");
  span.className = "meno-s-avatarom";
  span.append(prvokAvatara(avatar, menoPreKruh, velkost), document.createTextNode(meno));
  return span;
}
