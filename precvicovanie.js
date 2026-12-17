// ===== Desať Prstov – precvičovanie problémových kláves (fáza 26) =====
// Tlačidlo v „Moje výsledky“ pri mape chýb. Text sa poskladá zo skutočných slov
// z našich textov, v ktorých sú písmená, pri ktorých žiak najčastejšie chybuje.
// Ukladá sa ako samostatný druh „precvicovanie“: do úrovne ani rebríčkov sa
// nepočíta, do mapy chýb áno. Za precvičovanie sú avatary (Terč, Mechanik/Mechanička).

const POCET_PROBLEMOVYCH = 5;   // koľko najhorších písmen precvičujeme
const SLOV_PRECVICOVANIA = 14;  // dĺžka jedného textu
const MIN_POMER_CHYB = 0.05;    // znak je problémový, ak sa v ňom mýli aspoň v 5 % prípadov
const INTERPUNKCIA = [",", ".", "?", "!", ":", ";", "-"]; // fáza 27: dá sa precvičovať aj toto
const ZNAMIENKA_KONCA_VETY = [".", "?", "!"];

let aktualnePrecvicovanie = null; // { znaky } počas precvičovania, inak null

// Najproblémovejšie písmená (veľké a malé spolu), od najhoršieho
function problemovePismena() {
  const spolu = {};
  for (const [znak, u] of Object.entries(nacitajStatistikuKlavesov())) { // chyby.js
    // Písmená a od fázy 27 aj interpunkcia; medzery a čísla precvičí bežné písanie
    if (!/^\p{L}$/u.test(znak) && !INTERPUNKCIA.includes(znak)) continue;
    const z = znak.toLocaleLowerCase("sk");
    spolu[z] = spolu[z] || { spolu: 0, chyby: 0 };
    spolu[z].spolu += u.spolu;
    spolu[z].chyby += u.chyby;
  }
  return Object.entries(spolu)
    .filter(([, u]) => u.spolu >= MIN_POKUSOV && u.chyby / u.spolu >= MIN_POMER_CHYB) // chyby.js
    .sort((a, b) => b[1].chyby / b[1].spolu - a[1].chyby / a[1].spolu)
    .slice(0, POCET_PROBLEMOVYCH)
    .map(([z]) => z);
}

// Všetky slová z našich textov (bez interpunkcie, malými písmenami)
let slovnikPrecvicovania = null;
function slovnik() {
  if (slovnikPrecvicovania) return slovnikPrecvicovania;
  const vsetky = new Set();
  const texty = TEXTY.concat((textyOdUcitela || []).map((t) => t.text)); // texty.js, pribehy.js
  for (const text of texty) {
    for (const s of text.split(/\s+/)) {
      const slovo = s.replace(/[^\p{L}]/gu, "").toLocaleLowerCase("sk");
      if (slovo.length >= 2 && slovo.length <= 10) vsetky.add(slovo);
    }
  }
  slovnikPrecvicovania = [...vsetky];
  return slovnikPrecvicovania;
}

// Text (nahodny je z lekcie-obsah.js): striedame písmená a ku každému náhodné slovo, v ktorom je (radšej viackrát)
function textPrecvicovania(znaky) {
  const slova = slovnik();
  const pismena = znaky.filter((z) => !INTERPUNKCIA.includes(z));
  const znamienka = znaky.filter((z) => INTERPUNKCIA.includes(z));
  const vysledok = [];
  const pouzite = new Set();
  const nahodneSlovo = (z) => pouzi(vyberSlovo(z));
  const pouzi = (w) => (pouzite.add(w), w);
  const vyberSlovo = (z) => {
    const vsetky = z ? slova.filter((w) => w.includes(z)) : slova.filter((w) => w.length <= 7);
    const nepouzite = vsetky.filter((w) => !pouzite.has(w)); // radšej každé slovo raz
    const s = nepouzite.length ? nepouzite : vsetky;
    const viac = z ? s.filter((w) => w.split(z).length > 2 || pismena.filter((x) => w.includes(x)).length > 1) : [];
    if (viac.length && Math.random() < 0.5) return nahodny(viac);
    if (s.length) return nahodny(s);
    return z + nahodny(["a", "o", "e", "i", "u"]) + z; // písmeno, ktoré v textoch nie je (napr. ĺ)
  };
  for (let i = 0; i < SLOV_PRECVICOVANIA * 3 && vysledok.length < SLOV_PRECVICOVANIA; i++) {
    const z = znaky[vysledok.length % znaky.length];
    if (INTERPUNKCIA.includes(z)) {
      // Znamienko: slovo (s problémovým písmenom, ak nejaké je) + znamienko
      const slovo = nahodneSlovo(pismena.length ? nahodny(pismena) : null);
      vysledok.push(z === "-" ? slovo + "-" + nahodneSlovo(null) : slovo + z);
      continue;
    }
    vysledok.push(nahodneSlovo(z));
  }
  // Po bodke, otázniku a výkričníku začína ďalšie slovo veľkým písmenom (aj prvé slovo textu)
  const text = !znamienka.length ? vysledok : vysledok.map((w, i) =>
    i === 0 || ZNAMIENKA_KONCA_VETY.includes(vysledok[i - 1].slice(-1)) ? w.charAt(0).toLocaleUpperCase("sk") + w.slice(1) : w);
  let vysl = text.join(" ");
  if (znamienka.length && [",", ";", ":"].includes(vysl.slice(-1))) vysl = vysl.slice(0, -1); // text nekončí čiarkou
  if (znamienka.length && !ZNAMIENKA_KONCA_VETY.includes(vysl.slice(-1))) vysl += ".";
  return vysl;
}

// Tlačidlo „🎯 Precvičovanie problémových kláves“
function zacniPrecvicovanie() {
  const znaky = problemovePismena();
  const info = document.getElementById("infoPrecvicovania");
  if (znaky.length === 0) {
    info.textContent = "Zatiaľ nemáš žiadne problémové písmená – výborne! Alebo si toho napísal ešte málo.";
    return;
  }
  info.textContent = "";
  aktualnyTest = null;     // test.js
  aktualnaKapitola = null; // kniznica.js
  aktualneCvicenie = null; // lekcie.js
  aktualnePrecvicovanie = { znaky };
  ukazObrazovku("pisanie"); // kniznica.js
  dalsiText();              // pribehy.js → dalsiTextPrecvicovania
}

// Volá pribehy.js (Ďalší text / Enter): nový text podľa aktuálnych chýb
function dalsiTextPrecvicovania() {
  const znaky = problemovePismena();
  if (znaky.length) aktualnePrecvicovanie.znaky = znaky;
  aktualnyText = textPrecvicovania(aktualnePrecvicovanie.znaky); // script.js
  nastavHlavickuPisania(
    "🎯 Precvičovanie",
    `Znaky, pri ktorých sa najčastejšie mýliš: ${aktualnePrecvicovanie.znaky.map((z) => `„${z}“`).join(" ")} – píš pomaly a presne.`,
    true, "← Späť na moje výsledky"
  ); // kniznica.js
  document.getElementById("zdrojTextu").textContent = "";
  zacniCvicenie(); // script.js
  // Problémové klávesy svietia na klávesnici ako nové klávesy v lekcii
  const kody = new Set(aktualnePrecvicovanie.znaky.flatMap((z) => krokyPreZnak(z).map((k) => k.kod))); // klavesnica.js
  document.querySelectorAll("#klavesnica .klaves").forEach((k) => k.classList.toggle("nova", kody.has(k.dataset.kod)));
}

document.getElementById("zacatPrecvicovanie").addEventListener("click", zacniPrecvicovanie);
