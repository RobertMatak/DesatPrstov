// ===== Desať Prstov – precvičovanie problémových kláves (fáza 26) =====
// Tlačidlo v „Moje výsledky“ pri mape chýb. Text sa poskladá zo skutočných slov
// z našich textov, v ktorých sú písmená, pri ktorých žiak najčastejšie chybuje.
// Ukladá sa ako samostatný druh „precvicovanie“: do úrovne ani rebríčkov sa
// nepočíta, do mapy chýb áno. Za precvičovanie sú avatary (Terč, Mechanik/Mechanička).

const POCET_PROBLEMOVYCH = 5;   // koľko najhorších písmen precvičujeme
const SLOV_PRECVICOVANIA = 14;  // dĺžka jedného textu
const MIN_POMER_CHYB = 0.05;    // písmeno je problémové, ak sa v ňom mýli aspoň v 5 % prípadov

let aktualnePrecvicovanie = null; // { znaky } počas precvičovania, inak null

// Najproblémovejšie písmená (veľké a malé spolu), od najhoršieho
function problemovePismena() {
  const spolu = {};
  for (const [znak, u] of Object.entries(nacitajStatistikuKlavesov())) { // chyby.js
    if (!/^\p{L}$/u.test(znak)) continue; // medzery, čísla a interpunkciu precvičí bežné písanie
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
  const vysledok = [];
  for (let i = 0; i < SLOV_PRECVICOVANIA; i++) {
    const z = znaky[i % znaky.length];
    const vsetkySoZnakom = slova.filter((w) => w.includes(z));
    const nepouzite = vsetkySoZnakom.filter((w) => !vysledok.includes(w)); // radšej každé slovo raz
    const s = nepouzite.length ? nepouzite : vsetkySoZnakom;
    const viac = s.filter((w) => w.split(z).length > 2 || znaky.filter((x) => w.includes(x)).length > 1);
    let slovo = viac.length && Math.random() < 0.5 ? nahodny(viac) : s.length ? nahodny(s) : null;
    if (!slovo) slovo = z + nahodny(["a", "o", "e", "i", "u"]) + z; // písmeno, ktoré v textoch nie je (napr. ĺ)
    if (slovo === vysledok[vysledok.length - 1]) { i--; continue; }
    vysledok.push(slovo);
    if (vysledok.length > SLOV_PRECVICOVANIA * 3) break; // poistka
  }
  return vysledok.slice(0, SLOV_PRECVICOVANIA).join(" ");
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
    `Slová s písmenami, pri ktorých sa najčastejšie mýliš: ${aktualnePrecvicovanie.znaky.join(", ")}. Píš pomaly a presne.`,
    true, "← Späť na moje výsledky"
  ); // kniznica.js
  document.getElementById("zdrojTextu").textContent = "";
  zacniCvicenie(); // script.js
  // Problémové klávesy svietia na klávesnici ako nové klávesy v lekcii
  const kody = new Set(aktualnePrecvicovanie.znaky.flatMap((z) => krokyPreZnak(z).map((k) => k.kod))); // klavesnica.js
  document.querySelectorAll("#klavesnica .klaves").forEach((k) => k.classList.toggle("nova", kody.has(k.dataset.kod)));
}

document.getElementById("zacatPrecvicovanie").addEventListener("click", zacniPrecvicovanie);
