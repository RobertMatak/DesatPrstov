// ===== Prvky zo stránky (podľa id v index.html) =====
const textEl = document.getElementById("text");
const vstup = document.getElementById("vstup");
const napovedaEl = document.getElementById("napoveda");
const klavesnicaEl = document.getElementById("klavesnica");
const vysledokEl = document.getElementById("vysledok");

// ===== Stav cvičenia =====
let ZNAKY = [];        // znaky aktuálneho textu
let aktualnyText = ""; // text (úryvok), ktorý práve píšeme; vyberá ho pribehy.js
let pozicia = 0;       // index znaku, ktorý treba práve napísať
let pocetUhozov = 0;   // koľko znakov používateľ napísal (aj chybných)
let pocetChyb = 0;     // koľko z nich bolo chybných
let zaciatok = null;   // čas prvého úhozu (null = ešte nezačal)
let koniecCas = null;  // čas dopísania
let hotovo = false;
let mrtvyKlavesStlaceny = false; // stlačil už ´ alebo ˇ a čaká sa na písmeno?
let chybaNaPozicii = false; // fáza 21: na aktuálnom písmene už bola chyba (ráta sa len prvá)


// Začne písať aktuálny text od začiatku
function zacniCvicenie() {
  ZNAKY = Array.from(aktualnyText);
  pozicia = 0;
  pocetUhozov = 0;
  pocetChyb = 0;
  zaciatok = null;
  koniecCas = null;
  hotovo = false;
  mrtvyKlavesStlaceny = false;
  chybaNaPozicii = false;
  zacniStatistikuKlavesov(); // chyby.js

  vysledokEl.classList.add("skryty");
  vykresliText();
  aktualizujStaty();
  ukazDalsiKlaves();
  ukazPomocNaZaciatku(); // pomoc-pisania.js: nováčikom sa bublina otvorí sama
  skoncilPisat(); // aktivita.js: nový text – predošlý (nedopísaný) už nepíše
  vstup.focus();
}

// Vytvorí pre každý znak textu jeden <span>, aby sme ho vedeli zafarbiť
function vykresliText() {
  textEl.innerHTML = "";
  for (const znak of ZNAKY) {
    const span = document.createElement("span");
    span.textContent = znak;
    span.classList.add("znak");
    textEl.appendChild(span);
  }
  textEl.children[0].classList.add("aktualny");
}

// Zvýrazní na klávesnici, čo treba stlačiť ďalej, a vypíše nápovedu
function ukazDalsiKlaves() {
  if (hotovo) {
    zrusZvyraznenie();
    napovedaEl.textContent = "";
    return;
  }
  if (pozicia >= ZNAKY.length) {
    // Text je dopísaný, ale ostali chyby, ktoré treba opraviť (pozri spracujZnak)
    zrusZvyraznenie();
    napovedaEl.textContent = vyzadujeBezchybnyText()
      ? "Oprav červené písmená: vráť sa k nim klávesom Backspace a napíš ich znova. Úryvok sa ukončí, až keď bude bez chýb."
      : "Posledné písmeno je zle: vráť sa klávesom Backspace a napíš ho znova.";
    return;
  }
  const kroky = krokyPreZnak(ZNAKY[pozicia]);
  // Pri znakoch ako ó či ď: po stlačení ´ alebo ˇ ukážeme už písmeno
  const krok = mrtvyKlavesStlaceny && kroky.length > 1 ? 1 : 0;
  zvyrazniKrok(kroky[krok]);
  napovedaEl.textContent = (chybaNaPozicii ? "✋ To nebolo správne. " : "") + popisKrokov(kroky);
}

// Spracuje jeden napísaný znak
// Fáza 21: mimo testu sa písanie pri chybe zastaví – kurzor počká na správne
// písmeno, takže sa text po vynechanom písmene neposunie. Ráta sa len prvá
// chyba na písmene. V teste rýchlosti ide kurzor ďalej ako doteraz.
function spracujZnak(znak) {
  if (hotovo) return;
  if (pozicia >= ZNAKY.length) return; // na konci textu sa čaká na opravu chýb
  if (zaciatok === null) {
    zaciatok = Date.now();
    if (aktualnyTest) spustiOdpocetTestu(); // test.js: po minúte sa písanie zastaví
    zacalPisat(); // aktivita.js: učiteľ uvidí 🟢 (fáza 25)
  }

  const span = textEl.children[pozicia];
  const dobre = znak === ZNAKY[pozicia];

  if (!dobre) zvukChyby(); // zvuky.js: „ťuk“, ak má žiak zvuky zapnuté (fáza 26)
  if (!dobre && !aktualnyTest) {
    if (!chybaNaPozicii) {
      chybaNaPozicii = true;
      pocetUhozov++;
      pocetChyb++;
      zapisUhoz(ZNAKY[pozicia], false); // chyby.js
    }
    // Písmeno zablikne načerveno, kurzor ostáva na mieste
    span.classList.remove("chyba-tu");
    void span.offsetWidth; // reštart animácie aj pri ďalšej chybe
    span.classList.add("chyba-tu");
    return;
  }

  span.classList.remove("aktualny", "chyba-tu");
  pocetUhozov++;
  zapisUhoz(ZNAKY[pozicia], dobre); // chyby.js

  if (dobre) {
    skryPomoc(); // pomoc-pisania.js: po prvom správnom písmene bublina zmizne
    span.classList.add("spravne");
    if (chybaNaPozicii) span.classList.add("opravene"); // tu bola chyba
  } else {
    span.classList.add("chybne");
    pocetChyb++;
  }
  chybaNaPozicii = false;

  pozicia++;
  if (pozicia === ZNAKY.length) {
    // V knihách musí byť úryvok na konci bez chýb (kniznica.js)
    if (vyzadujeBezchybnyText() && textEl.querySelector(".chybne")) return;
    // V náhodných textoch a lekciách aspoň posledný znak (aby sa koniec nedoťukával naslepo).
    // Test končí časom, tam sa nečaká.
    if (!aktualnyTest && span.classList.contains("chybne")) return;
    koniec();
  } else {
    textEl.children[pozicia].classList.add("aktualny");
  }
}

// Backspace: vráti sa o jeden znak späť
function vratSpat() {
  if (hotovo || pozicia === 0) return;
  if (pozicia < ZNAKY.length) textEl.children[pozicia].classList.remove("aktualny", "chyba-tu");
  pozicia--;
  chybaNaPozicii = false;
  const span = textEl.children[pozicia];
  span.classList.remove("spravne", "chybne", "opravene");
  span.classList.add("aktualny");
  ukazDalsiKlaves();
  if (aktualnyTest) posunTextTestu(); // test.js
}

// Text je dopísaný
function koniec() {
  hotovo = true;
  skoncilPisat(); // aktivita.js
  koniecCas = Date.now();
  if (aktualnyTest) koniecCas = Math.min(koniecCas, zaciatok + DLZKA_TESTU * 1000); // test.js: presne 1 minúta
  aktualizujStaty();

  const staty = vypocitajStaty();
  document.getElementById("vysledokRychlost").textContent = staty.rychlost;
  document.getElementById("vysledokPresnost").textContent = staty.presnost;
  document.getElementById("vysledokChyby").textContent = pocetChyb;
  document.getElementById("vysledokCas").textContent = formatujCas(staty.sekundy);

  // Uloženie výsledku (len ak je rýchlosť číslo, nie "–")
  const rekordEl = document.getElementById("novyRekord");
  rekordEl.classList.add("skryty");
  document.getElementById("stavUlozenia").textContent = "";
  // Fáza 21: test, v ktorom žiak nenapísal ani jedno slovo, sa neukladá
  const prazdnyTest = aktualnyTest && staty.rychlost === 0;
  if (prazdnyTest) {
    document.getElementById("stavUlozenia").textContent = "Pokus sa neuložil – nenapísal si ani jedno slovo.";
  }
  if (typeof staty.rychlost === "number" && !prazdnyTest) {
    const predtym = zhrnutie(nacitajVysledky());
    if (predtym !== null && staty.rychlost > predtym.rekord) {
      rekordEl.classList.remove("skryty");
    }
    if (aktualnyTest) maxTestuPred = maxTestuVRoku(nacitajVysledky()); // test.js: maximum pred týmto pokusom (fáza 26)
    const klavesy = ulozStatistikuKlavesov(); // chyby.js: štatistika z tohto textu
    ulozVysledok({                              // vysledky.js: do pamäte a na server
      datum: new Date().toISOString(),
      text: aktualnyTest                        // test.js
        ? `Test rýchlosti ${aktualnyTest.nazov}`
        : aktualneCvicenie                      // lekcie.js
        ? `Lekcia ${aktualneCvicenie.lekcia}, cvičenie ${aktualneCvicenie.cvicenie}`
        : aktualnePrecvicovanie                 // precvicovanie.js
        ? `Precvičovanie: ${aktualnePrecvicovanie.znaky.join(", ")}`
        : aktualnyText.split(" ").slice(0, 3).join(" ") + "…",
      rychlost: staty.rychlost,                 // slov za minútu
      presnost: staty.presnost,
      chyby: pocetChyb,
      sekundy: Math.round(staty.sekundy),
      druh: aktualnyTest ? "test" : aktualneCvicenie ? "lekcia" : aktualnaKapitola ? "kniha"
        : aktualnePrecvicovanie ? "precvicovanie" : "nahodne", // test.js, lekcie.js, kniznica.js, precvicovanie.js
      test_id: aktualnyTest ? aktualnyTest.id : null,
      kapitola_id: aktualnaKapitola ? aktualnaKapitola.id : null,
      lekcia: aktualneCvicenie ? aktualneCvicenie.lekcia : null,
      cvicenie: aktualneCvicenie ? aktualneCvicenie.cvicenie : null,
    }, klavesy);
    vykresliVysledky();
  }
  poDopisaniUryvku(staty.presnost); // kniznica.js: postup v kapitole alebo hviezdy v lekcii
  if (typeof staty.rychlost === "number" && !prazdnyTest) skontrolujNovuUroven(); // uroven-ziak.js: gratulácia (po okne testu)

  vysledokEl.classList.remove("skryty");
}

// ===== Štatistiky =====
function vypocitajStaty() {
  const teraz = hotovo ? koniecCas : Date.now();
  let sekundy = zaciatok === null ? 0 : (teraz - zaciatok) / 1000;
  if (aktualnyTest) sekundy = Math.min(sekundy, DLZKA_TESTU); // test.js: najviac 1 minúta
  const spravne = textEl.querySelectorAll(".spravne").length;
  // Slová za minútu: podľa medzinárodného zvyku sa 1 slovo počíta ako 5 znakov
  // (vrátane medzier), aby sa dali porovnať texty s krátkymi aj dlhými slovami.
  // Prvé 2 sekundy je rýchlosť nespoľahlivá, preto ju ešte neukazujeme.
  const rychlost = sekundy < 2 ? "–" : Math.round(spravne / 5 / (sekundy / 60));
  // Fáza 21: bez jediného úderu nemôže byť presnosť 100 %
  const presnost = pocetUhozov === 0
    ? 0
    : Math.round(((pocetUhozov - pocetChyb) / pocetUhozov) * 100);
  return { sekundy, rychlost, presnost };
}

// 75 sekúnd → "1:15"
function formatujCas(sekundy) {
  const s = Math.floor(sekundy);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function aktualizujStaty() {
  const staty = vypocitajStaty();
  document.getElementById("zivaRychlost").textContent = staty.rychlost;
  document.getElementById("zivaPresnost").textContent = pocetUhozov === 0 ? "–" : staty.presnost;
  document.getElementById("zivaChyby").textContent = pocetChyb;
  // V teste ukazujeme, koľko času ostáva (test.js), inak koľko uplynulo
  document.getElementById("zivyCas").textContent = aktualnyTest
    ? formatujCas(Math.ceil(DLZKA_TESTU - staty.sekundy))
    : formatujCas(staty.sekundy);
}

// Štatistiky sa obnovujú aj vtedy, keď nepíšeš (čas beží ďalej)
setInterval(() => {
  if (zaciatok !== null && !hotovo) aktualizujStaty();
}, 500);

// ===== Písanie z klávesnice =====
// Písmená čítame zo skrytého políčka, nie priamo z klávesov. Vďaka tomu
// fungujú aj mŕtve klávesy (´ a ˇ): políčko nám dá až hotové "ó" alebo "ď".
function spracujVstup() {
  const napisane = vstup.value.normalize("NFC");
  vstup.value = "";
  for (const znak of napisane) {
    spracujZnak(znak);
  }
  mrtvyKlavesStlaceny = false;
  aktualizujStaty();
  ukazDalsiKlaves();
  if (aktualnyTest) posunTextTestu(); // test.js: dlhý text sa posúva s písaním
}

vstup.addEventListener("input", (udalost) => {
  if (udalost.isComposing) return; // mŕtvy kláves ešte čaká na písmeno
  spracujVstup();
});
vstup.addEventListener("compositionend", spracujVstup);

vstup.addEventListener("keydown", (udalost) => {
  stlacKlaves(udalost.code);

  if (udalost.key === "Dead") {
    mrtvyKlavesStlaceny = true;
    ukazDalsiKlaves();
  } else if (udalost.key === "Backspace") {
    udalost.preventDefault();
    vratSpat();
    aktualizujStaty();
  } else if (udalost.key === "Enter" && hotovo) {
    dalsiText();
  }
});
vstup.addEventListener("keyup", (udalost) => pustiKlaves(udalost.code));

// ===== Focus: kliknutie kamkoľvek vráti písanie do políčka =====
// (okrem kliknutia do políčok a na tlačidlá, napr. pri prihlasovaní)
document.addEventListener("click", (udalost) => {
  if (udalost.target.closest("input, textarea, button, label, select")) return;
  if (document.getElementById("aplikacia").classList.contains("skryty")) return;
  if (document.getElementById("obrazovka-pisanie").classList.contains("skryty")) return; // knižnica, výsledky
  if (!document.getElementById("okno").classList.contains("skryty")) return;            // okno so zvieratkom (uroven-ziak.js)
  vstup.focus();
});
vstup.addEventListener("blur", () => {
  document.body.classList.add("neaktivny");
  pustiVsetkyKlavesy();
});
vstup.addEventListener("focus", () => document.body.classList.remove("neaktivny"));

// ===== Tlačidlá =====
document.getElementById("dalsi").addEventListener("click", () => dalsiText()); // dalsiText je v pribehy.js
document.getElementById("zopakovat").addEventListener("click", zacniCvicenie);

// ===== Štart =====
// Aplikácia sa spustí až po prihlásení žiaka (volá ju ziak.js)
function spustiAplikaciu() {
  vykresliKlavesnicu(klavesnicaEl);
  pripravUroven();              // uroven-ziak.js: zvieratko v menu
  aktualizujAvatarMenu();       // avatar-ziak.js
  nacitajAvatary(false);        // avatar-ziak.js: odomknuté avatary (bez okna)
  if (obnovObrazovku()) return; // kniznica.js: po F5 tam, kde žiak bol
  ukazDomov();                  // domov.js: po prihlásení vždy Domov
}
