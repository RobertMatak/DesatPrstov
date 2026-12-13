// ===== Úroveň žiaka v aplikácii (výpočet je v urovne.js) =====
// - karta úrovne na Domove a malé zvieratko v menu
// - gratulácia, keď žiak dosiahne novú úroveň (raz, prehliadač si pamätá najvyššiu oslávenú)
// - okno so zvieratkom (používa ho aj test rýchlosti v test.js)

let nastavenieUrovni = zlucUrovne(null); // nastavenie učiteľa príde zo servera (pribehy.js)
const KLUC_OSLAVENA = "desatPrstov.oslavenaUroven"; // { ziak, index } najvyššia oslávená úroveň

const mojaUroven = () => urovenZiaka(nacitajVysledky(), nastavenieUrovni); // vysledky.js

// Po prihlásení a po každom výsledku: zvieratko v menu
function aktualizujUrovenMenu() {
  const u = mojaUroven().uroven;
  podlaId("urovenZiaka").textContent = `${u.emoji} ${u.nazov}`; // podlaId je z kniznica.js
}

// ===== Karta úrovne na Domove (volá domov.js) =====
function vykresliUrovenDomov() {
  const u = mojaUroven();
  const karta = podlaId("urovenKarta");
  karta.innerHTML = "";

  const zviera = document.createElement("div");
  zviera.className = "uroven-zviera";
  zviera.textContent = u.uroven.emoji;

  const info = document.createElement("div");
  info.className = "uroven-info";
  const nazov = document.createElement("div");
  nazov.className = "uroven-nazov";
  nazov.textContent = `Tvoja úroveň: ${u.uroven.nazov}`;
  const veta = document.createElement("div");
  veta.className = "uroven-veta";
  veta.textContent = u.uroven.veta;
  info.append(nazov, veta);

  if (u.dalsia) {
    // Pruh od hranice tejto úrovne po hranicu ďalšej
    const percent = Math.max(0, Math.min(100,
      Math.round(((u.rychlost - u.uroven.od) / (u.dalsia.od - u.uroven.od)) * 100)));
    const pruh = vytvorPruh(percent); // kniznica.js
    pruh.classList.add("uroven-pruh");
    const ciel = document.createElement("div");
    ciel.className = "uroven-ciel";
    ciel.textContent = `${desatinne(u.rychlost)} slov/min · do úrovne ${u.dalsia.emoji} ${u.dalsia.nazov} ` +
      `ti chýba ${desatinne(u.chyba)} slov/min`;
    info.append(pruh, ciel);
  } else {
    const ciel = document.createElement("div");
    ciel.className = "uroven-ciel";
    ciel.textContent = `${desatinne(u.rychlost)} slov/min · máš najvyššiu úroveň! 🏆`;
    info.appendChild(ciel);
  }

  const vysvetlenie = document.createElement("div");
  vysvetlenie.className = "uroven-vysvetlenie";
  const n = nastavenieUrovni.pocet;
  vysvetlenie.textContent = (n === 1 ? "Úroveň je tvoj najlepší text alebo test " : `Úroveň je priemer tvojich ${n} najlepších textov alebo testov `) +
    `s presnosťou aspoň ${nastavenieUrovni.presnost} % (lekcie sa nerátajú).` +
    (u.pocet < n ? ` Zatiaľ ich máš ${u.pocet} z ${n}, ostatné sa rátajú ako 0.` : "");
  info.appendChild(vysvetlenie);

  karta.append(zviera, info);
}

// ===== Gratulácia k novej úrovni =====
function nacitajOslavenu() {
  try {
    const z = JSON.parse(localStorage.getItem(KLUC_OSLAVENA));
    return z && z.ziak === znackaZiaka ? z.index : null; // ziak.js
  } catch (chyba) {
    return null;
  }
}

function ulozOslavenu(index) {
  try {
    localStorage.setItem(KLUC_OSLAVENA, JSON.stringify({ ziak: znackaZiaka, index }));
  } catch (chyba) {}
}

// Po prihlásení (volá script.js): doterajšiu úroveň si len zapamätáme, gratulovať netreba
function pripravUroven() {
  const index = mojaUroven().index;
  const oslavena = nacitajOslavenu();
  if (oslavena === null || index < oslavena) ulozOslavenu(index); // učiteľ mohol zvýšiť hranice
  aktualizujUrovenMenu();
}

// Po každom výsledku (volá script.js): nová úroveň → okno s gratuláciou
function skontrolujNovuUroven() {
  const u = mojaUroven();
  const oslavena = nacitajOslavenu();
  aktualizujUrovenMenu();
  if (oslavena !== null && u.index <= oslavena) return;
  ulozOslavenu(u.index);
  if (oslavena === null) return;
  ukazOkno({
    nadpis: `🎉 Nová úroveň: ${u.uroven.nazov}!`,
    zviera: u.uroven.zviera,
    veta: u.uroven.veta,
    text: `Tvoja rýchlosť je ${desatinne(u.rychlost)} slov/min.` +
      (u.dalsia ? ` Ďalšia úroveň: ${u.dalsia.emoji} ${u.dalsia.nazov} od ${u.dalsia.od} slov/min.` : " Vyššia úroveň už nie je!"),
  });
}

// ===== Okno so zvieratkom (prekryv cez celú stránku) =====
// Okná idú po jednom: ďalšie sa ukáže, až keď žiak zatvorí predchádzajúce.
// Prvú sekundu je OK vypnuté, aby ho žiak, ktorý ešte píše (medzerník, Enter),
// omylom hneď nestlačil.
const frontOkien = [];

function ukazOkno(okno) {
  frontOkien.push(okno);
  if (frontOkien.length === 1) otvorOkno(okno);
}

function otvorOkno({ nadpis, zviera, veta, text, prvky }) {
  podlaId("oknoNadpis").textContent = nadpis;
  const miesto = podlaId("oknoScena");
  miesto.innerHTML = "";
  if (zviera) miesto.appendChild(vytvorScenu(zviera));
  if (prvky) miesto.appendChild(prvky); // napr. nové avatary (avatar-ziak.js)
  podlaId("oknoVeta").textContent = veta ? `„${veta}“` : "";
  podlaId("oknoText").textContent = text || "";

  const ok = podlaId("oknoOk");
  ok.disabled = true;
  podlaId("vstup").blur(); // písanie ani Enter nesmú ísť do textu
  podlaId("okno").classList.remove("skryty");
  setTimeout(() => {
    ok.disabled = false;
    ok.focus();
  }, 1000);
}

podlaId("oknoOk").addEventListener("click", () => {
  const zatvorene = frontOkien.shift();
  if (frontOkien.length > 0) return otvorOkno(frontOkien[0]);
  podlaId("okno").classList.add("skryty");
  podlaId("oknoScena").innerHTML = ""; // animácia nemusí bežať v skrytom okne
  if (zatvorene && zatvorene.poZatvoreni) zatvorene.poZatvoreni();
  if (!podlaId("obrazovka-pisanie").classList.contains("skryty")) {
    podlaId("vysledok").scrollIntoView({ block: "nearest" });
    podlaId("vstup").focus(); // Enter = ďalší text / skúsiť znova
  }
});
