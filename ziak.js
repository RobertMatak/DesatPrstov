// ===== Prihlásenie žiaka kódom =====
// Fáza 22: kód si prehliadač pamätá len do zatvorenia (sessionStorage).
// Na spoločnom školskom počítači tak ďalšie dieťa nebude prihlásené
// za predchádzajúce. Obnovenie stránky (F5) žiaka neodhlási.
// Pri každom otvorení stránky sa kód overí na serveri: ak ho učiteľ
// medzitým zmenil alebo žiaka vypol, žiak sa musí prihlásiť znova.

const KLUC_KOD = "desatPrstov.kod";
let kodZiaka = null;   // kód prihláseného žiaka (používa vysledky.js)
let znackaZiaka = null; // odtlačok kódu – v trvalej pamäti prehliadača neukladáme samotný kód

// Odtlačok kódu (SHA-256): podľa neho spoznáme toho istého žiaka (napr. oslávenú
// úroveň), ale z neho sa kód spätne nedá prečítať.
async function znackaKodu(kod) {
  try {
    const bajty = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("desatPrstov:" + kod));
    return Array.from(new Uint8Array(bajty).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
  } catch (chyba) {
    let h = 5381;
    for (const c of "desatPrstov:" + kod) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
    return "h" + h.toString(16);
  }
}

// ----- Fáza 23: záznam prihlásenia (škola / mimo školy, prehliadač, zariadenie) -----
// Zariadenie dostane raz náhodné označenie (nie je v ňom nič o žiakovi ani počítači),
// aby učiteľ videl, či sa žiak prihlásil z toho istého alebo iného zariadenia.
const KLUC_ZARIADENIE = "desatPrstov.zariadenie";

function oznacenieZariadenia() {
  try {
    let id = localStorage.getItem(KLUC_ZARIADENIE);
    if (!/^[a-z0-9]{8}$/.test(id || "")) {
      const ZNAKY_ID = "abcdefghijkmnpqrstuvwxyz23456789";
      id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ZNAKY_ID[b % 32]).join("");
      localStorage.setItem(KLUC_ZARIADENIE, id);
    }
    return id;
  } catch (chyba) {
    return null;
  }
}

function popisPrehliadaca() {
  const ua = navigator.userAgent;
  const prehliadac = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera"
    : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome"
    : /Safari/.test(ua) ? "Safari" : "iný prehliadač";
  const system = /iPhone/.test(ua) ? "iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPad"
    : /Android/.test(ua) ? "Android" : /CrOS/.test(ua) ? "Chromebook"
    : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac"
    : /Linux/.test(ua) ? "Linux" : "iný systém";
  return `${prehliadac}, ${system}`;
}

// Nečakáme na odpoveď – keď sa zápis nepodarí (napr. bez internetu), nič sa nedeje
function zaznamenajPrihlasenie(kod) {
  try {
    db.rpc("zaznamenaj_prihlasenie", {
      p_kod: kod, p_prehliadac: popisPrehliadaca(), p_zariadenie: oznacenieZariadenia(),
    }).then(() => {}, () => {});
  } catch (chyba) {}
}

// Staršie verzie ukladali do trvalej pamäti aj samotný kód – nahradíme ho odtlačkom
function prepisStareZaznamy(kod) {
  for (const kluc of [KLUC_OSLAVENA, KLUC_ZNAME_AVATARY, KLUC_POSLEDNA_KNIHA]) {
    try {
      const z = JSON.parse(localStorage.getItem(kluc));
      if (!z || z.kod === undefined) continue;
      if (z.kod === kod) {
        delete z.kod;
        z.ziak = znackaZiaka;
        localStorage.setItem(kluc, JSON.stringify(z));
      } else {
        localStorage.removeItem(kluc); // patril inému žiakovi
      }
    } catch (chyba) {}
  }
}

const prihlasenieEl = document.getElementById("prihlasenieZiaka");
const aplikaciaEl = document.getElementById("aplikacia");
const poleKodu = document.getElementById("kodZiaka");
const chybaEl = document.getElementById("prihlasenieChyba");

function ukazPrihlasenie(sprava = "") {
  aplikaciaEl.classList.add("skryty");
  prihlasenieEl.classList.remove("skryty");
  chybaEl.textContent = sprava;
  poleKodu.focus();
}

// Overí kód na serveri, načíta výsledky a spustí aplikáciu.
// Vráti chybovú správu, alebo null, ak všetko prebehlo v poriadku.
async function prihlas(kod) {
  const { data: ziak, error } = await db.rpc("prihlas_ziaka", { p_kod: kod });
  if (error) return "Nepodarilo sa spojiť so serverom. Skontroluj internet a skús znova.";
  if (ziak === null) return "Tento kód nepoznám. Skontroluj ho na kartičke.";

  kodZiaka = kod;
  zaznamenajPrihlasenie(kod); // fáza 23
  znackaZiaka = await znackaKodu(kod);
  prepisStareZaznamy(kod);
  try {
    sessionStorage.setItem(KLUC_KOD, kod);
    localStorage.removeItem(KLUC_KOD); // starší spôsob zapamätania (do fázy 21)
    // Výsledky zo starej verzie (uložené v prehliadači) už nepoužívame
    localStorage.removeItem("desatPrstov.vysledky");
    localStorage.removeItem("desatPrstov.klavesy");
    // Voľby režimu z fázy 6 už nepoužívame
    localStorage.removeItem("desatPrstov.rezim");
    localStorage.removeItem("desatPrstov.pribeh");
  } catch (chyba) {}

  // Najprv pošleme výsledky, ktoré sa minule nepodarilo uložiť, potom načítame všetky
  await odosliNeodoslane(); // vysledky.js
  const { data: udaje, error: chybaUdajov } = await db.rpc("moje_vysledky", { p_kod: kod });
  if (chybaUdajov || udaje === null) return "Nepodarilo sa načítať tvoje výsledky. Skús to znova.";

  await nacitajUdajeZiaka(true); // pribehy.js: texty, knihy, dĺžka úryvku, postup v kapitolách
  nastavVysledky(udaje.vysledky);          // vysledky.js
  nastavStatistikuKlavesov(udaje.klavesy); // chyby.js

  document.getElementById("menoZiaka").textContent = ziak.meno;
  document.getElementById("triedaZiaka").textContent = "trieda " + ziak.trieda;
  prihlasenieEl.classList.add("skryty");
  aplikaciaEl.classList.remove("skryty");
  spustiAplikaciu(); // script.js
  return null;
}

document.getElementById("prihlasenieForm").addEventListener("submit", async (udalost) => {
  udalost.preventDefault();
  const tlacidlo = udalost.submitter;
  tlacidlo.disabled = true;
  chybaEl.textContent = "";

  const chyba = await prihlas(poleKodu.value.trim().toUpperCase());
  if (chyba) chybaEl.textContent = chyba;
  tlacidlo.disabled = false;
});

document.getElementById("odhlasitZiaka").addEventListener("click", () => {
  try {
    sessionStorage.removeItem(KLUC_KOD);
    localStorage.removeItem(KLUC_KOD);
    sessionStorage.removeItem(KLUC_OBRAZOVKA); // kniznica.js: ďalší žiak začne odznova
  } catch (chyba) {}
  location.reload(); // načíta stránku odznova, bez prihlásenia
});

// ===== Štart: je kód zapamätaný? =====
(async () => {
  let ulozenyKod = null;
  try {
    localStorage.removeItem(KLUC_KOD); // fáza 22: trvalo zapamätaný kód zo starších verzií zmažeme
    ulozenyKod = sessionStorage.getItem(KLUC_KOD);
  } catch (chyba) {}

  if (!ulozenyKod) return ukazPrihlasenie();

  const chyba = await prihlas(ulozenyKod);
  if (chyba) {
    // Kód už neplatí (zmenený alebo vypnutý) alebo nejde internet
    if (chyba.startsWith("Tento kód")) {
      try { sessionStorage.removeItem(KLUC_KOD); } catch (e) {}
      ukazPrihlasenie("Tvoj kód už neplatí. Opýtaj sa učiteľa na nový.");
    } else {
      poleKodu.value = ulozenyKod;
      ukazPrihlasenie(chyba);
    }
  }
})();
