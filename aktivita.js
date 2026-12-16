// ===== Desať Prstov – kto práve píše (fáza 25) =====
// Pri prvom písmene cvičenia žiak oznámi „práve píšem lekciu 5 / 2“ a učiteľ
// v admine uvidí pri jeho mene 🟢. Po dopísaní oznámi „skončil som“.
// Počas písania raz za minútu potvrdí, že stále píše. Keď žiak zavrie okno
// alebo odíde inam, potvrdenia prestanú a 🟢 v admine po 2 minútach zmizne.
// Ukladá sa len aktuálny stav (faza25.sql → som_aktivny), žiadna história.

const INTERVAL_AKTIVITY = 60 * 1000;
let casovacAktivity = null;

function popisAktivity() {
  if (aktualnyTest) return "test rýchlosti";                                    // test.js
  if (aktualneCvicenie) return `lekcia ${aktualneCvicenie.lekcia} / ${aktualneCvicenie.cvicenie}`; // lekcie.js
  if (aktualnaKapitola) return "kniha" + (aktualnaKniha ? ": " + aktualnaKniha.nazov : ""); // kniznica.js
  if (aktualnePrecvicovanie) return "precvičovanie"; // precvicovanie.js
  return "náhodný text";
}

// Nečakáme na odpoveď – keď sa to nepodarí (napr. bez internetu), nič sa nedeje
function oznamAktivitu(co) {
  if (!kodZiaka) return; // ziak.js
  try {
    db.rpc("som_aktivny", { p_kod: kodZiaka, p_co: co }).then(() => {}, () => {});
  } catch (chyba) {}
}

// Žiak práve píše na obrazovke písania (nie je v menu, text nie je dopísaný)
const stalePise = () =>
  zaciatok !== null && !hotovo && !document.getElementById("obrazovka-pisanie").classList.contains("skryty"); // script.js

function zacalPisat() {
  oznamAktivitu(popisAktivity());
  clearInterval(casovacAktivity);
  casovacAktivity = setInterval(() => {
    if (stalePise()) oznamAktivitu(popisAktivity());
    else skoncilPisat();
  }, INTERVAL_AKTIVITY);
}

function skoncilPisat() {
  if (casovacAktivity === null) return; // nepísal – netreba nič oznamovať
  clearInterval(casovacAktivity);
  casovacAktivity = null;
  oznamAktivitu(null);
}

// Zatvorenie okna či karty: skúsime ešte oznámiť koniec (ak nestihne, 🟢 zmizne do 2 minút)
window.addEventListener("pagehide", () => skoncilPisat());
