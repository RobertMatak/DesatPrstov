// ===== Desať Prstov – 🟢 kto práve píše (fáza 25) =====
// Žiak pri prvom písmene oznámi, čo píše (aktivita.js → som_aktivny), po dopísaní
// oznámi koniec. Počas písania sa ozýva raz za minútu. Tu pri jeho mene
// v prehľade triedy svieti 🟢 – zmeny chodia naživo (vysledky-admin.js → spustiNazivo).
// Kto sa 2 minúty neozval (zavrel okno, vypadol internet), tomu 🟢 zmizne sám.

const AKTIVITA_PLATI = 2 * 60 * 1000 + 15 * 1000; // 2 min + malá rezerva na oneskorenie
let aktivitaZiakov = {}; // ziak_id → { co, videne } (videne = čas podľa hodín tohto počítača)

// Databáza ešte bez faza25.sql? Potom guličky potichu nebudú.
async function nacitajAktivitu() {
  const { data, error } = await db.from("aktivita").select("ziak_id, co, posledne");
  if (error) return;
  // Čas z databázy (ak by hodiny tohto počítača išli pozadu, nedovolíme „budúcnosť“)
  aktivitaZiakov = {};
  for (const a of data) {
    aktivitaZiakov[a.ziak_id] = { co: a.co, videne: Math.min(Date.now(), new Date(a.posledne).getTime()) };
  }
  vykresliAktivitu();
}

// Zmena naživo: začal / stále píše (INSERT, UPDATE) alebo skončil (DELETE)
function zmenaAktivity(zmena) {
  if (zmena.eventType === "DELETE") {
    if (zmena.old && zmena.old.ziak_id) delete aktivitaZiakov[zmena.old.ziak_id];
  } else if (zmena.new && zmena.new.ziak_id) {
    aktivitaZiakov[zmena.new.ziak_id] = { co: zmena.new.co, videne: Date.now() };
  }
  vykresliAktivitu();
}

function vykresliAktivitu() {
  const teraz = Date.now();
  for (const tr of document.querySelectorAll("#prehladTriedy tr[data-ziak]")) {
    const a = aktivitaZiakov[tr.dataset.ziak];
    const pise = a && teraz - a.videne < AKTIVITA_PLATI;
    const gulka = tr.querySelector(".pise");
    if (!gulka) continue;
    gulka.classList.toggle("skryty", !pise);
    gulka.textContent = pise ? "🟢 " + a.co : "";
    gulka.title = pise ? "Práve píše" : "";
  }
}

// Guličky, ktorým vypršal čas, zhasneme aj bez novej správy
setInterval(vykresliAktivitu, 15 * 1000);
