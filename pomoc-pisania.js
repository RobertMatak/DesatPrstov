// ===== Desať Prstov – pomoc pri písaní (fáza 23) =====
// 1) Bublina 💬❔ s vysvetlením, čo robiť. Nováčikom (menej ako 3 dokončené
//    cvičenia) sa pri každom novom texte otvorí sama, ostatní si ju otvoria
//    kliknutím. Po prvom správne napísanom písmene zmizne.
// 2) Upozornenie na zapnutý Caps Lock – kým ho žiak nevypne.

const POCET_PRE_NOVACIKA = 1; // bublina sa sama otvorí len pri úplne prvom cvičení (fáza 25)

const pomocBublina = document.getElementById("pomocBublina");

function ukazPomoc() {
  pomocBublina.classList.remove("skryty");
}

function skryPomoc() {
  if (!pomocBublina.classList.contains("skryty")) pomocBublina.classList.add("skryty");
}

// Volá script.js pri každom novom texte
function ukazPomocNaZaciatku() {
  const pocet = typeof nacitajVysledky === "function" ? nacitajVysledky().length : 0; // vysledky.js
  if (pocet < POCET_PRE_NOVACIKA) ukazPomoc();
  else skryPomoc();
}

document.getElementById("pomocTlacidlo").addEventListener("click", () => {
  pomocBublina.classList.toggle("skryty");
  vstup.focus(); // aby sa dalo hneď písať ďalej (script.js)
});

document.getElementById("pomocZavriet").addEventListener("click", () => {
  skryPomoc();
  vstup.focus();
});


// ----- Caps Lock -----
const capsLockEl = document.getElementById("capsLock");

function nastavCapsLock(zapnuty) {
  capsLockEl.classList.toggle("skryty", !zapnuty);
  // Na klávesnici na obrazovke sa kláves Caps rozsvieti (klavesnica.js)
  klavesyPodlaKodu("CapsLock").forEach((k) => k.classList.toggle("caps-zapnuty", zapnuty));
}

for (const typ of ["keydown", "keyup"]) {
  document.addEventListener(typ, (udalost) => {
    if (typeof udalost.getModifierState !== "function") return;
    nastavCapsLock(udalost.getModifierState("CapsLock"));
  }, true);
}
