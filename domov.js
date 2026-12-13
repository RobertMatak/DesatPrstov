// ===== Domov (aplikácia žiaka) =====
// Prvá obrazovka po prihlásení: dlaždice so všetkými časťami aplikácie.
// Každá dlaždica má krátky popis a stav žiaka (koľko lekcií má hotových,
// či beží test, kde pokračovať v príbehu, miesto v rebríčku, posledný výsledok).
// Stav testu a rekordov sa načíta zo servera, ostatné je už v pamäti.

const KLUC_POSLEDNA_KNIHA = "desatPrstov.poslednaKniha"; // { ziak, kniha } – kniha, ktorú žiak naposledy písal

// 1 rekord, 2 rekordy, 5 rekordov
const sklonuj = (n, jeden, dva, pat) => `${n} ${n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pat}`;

// Volá kniznica.js pri otvorení kapitoly
function zapamatajPoslednuKnihu(kniha) {
  try {
    localStorage.setItem(KLUC_POSLEDNA_KNIHA, JSON.stringify({ ziak: znackaZiaka, kniha: kniha.id })); // ziak.js
  } catch (chyba) {}
}

const DLAZDICE_DOMOV = [
  {
    cast: "lekcie", ikona: "⌨️", nazov: "Lekcie",
    popis: "Nauč sa klávesy krok za krokom. Za presné písanie dostávaš hviezdy.",
    stav: stavLekciiDomov,
  },
  {
    cast: "test", ikona: "⏱️", nazov: "Test rýchlosti",
    popis: "Jedna minúta, rovnaký text pre celú školu. Koľko slov stihneš?",
    stav: stavTestuDomov,
  },
  {
    cast: "nahodne", ikona: "✏️", nazov: "Náhodné texty",
    popis: "Krátke úryvky na rozcvičku. Každý je iný, píš, koľko chceš.",
    stav: () => `Úryvky po približne ${slovNaUryvok} slovách`, // pribehy.js
  },
  {
    cast: "pribehy", ikona: "📚", nazov: "Príbehy",
    popis: "Píš knihy kapitolu po kapitole. Každý dopísaný úryvok sa uloží, nabudúce pokračuješ tam, kde si skončil.",
    stav: stavPribehovDomov,
  },
  {
    cast: "rekordy", ikona: "🏆", nazov: "Rekordy",
    popis: "Tvoje miesto v triede a v škole a sieň slávy najlepších.",
    stav: stavRekordovDomov,
  },
  {
    cast: "vysledky", ikona: "📈", nazov: "Moje výsledky",
    popis: "Graf tvojej rýchlosti a klávesy, na ktorých sa najčastejšie mýliš.",
    stav: stavVysledkovDomov,
  },
];

function ukazDomov() {
  aktualnaKapitola = null; // kniznica.js
  aktualneCvicenie = null; // lekcie.js
  aktualnyTest = null;     // test.js

  const meno = podlaId("menoZiaka").textContent.trim().split(" ")[0];
  podlaId("pozdrav").textContent = meno ? `Ahoj, ${meno}! 👋` : "Ahoj! 👋";
  vykresliUrovenDomov(); // uroven-ziak.js
  vykresliAvatarDomov(); // avatar-ziak.js

  const obal = podlaId("dlazdiceDomov");
  obal.innerHTML = "";
  for (const d of DLAZDICE_DOMOV) {
    const dlazdica = document.createElement("button");
    dlazdica.className = "dlazdica-domov";
    dlazdica.dataset.cast = d.cast;

    const ikona = document.createElement("div");
    ikona.className = "ikona";
    ikona.textContent = d.ikona;
    const nazov = document.createElement("div");
    nazov.className = "nazov";
    nazov.textContent = d.nazov;
    const popis = document.createElement("div");
    popis.className = "popis";
    popis.textContent = d.popis;
    const stav = document.createElement("div");
    stav.className = "stav";

    dlazdica.append(ikona, nazov, popis, stav);
    // Stav môže byť text, alebo funkcia, ktorá ho doplní neskôr (zo servera)
    const vysledok = d.stav(stav, dlazdica);
    if (typeof vysledok === "string") stav.textContent = vysledok;

    dlazdica.addEventListener("click", () => {
      if (d.cast === "pribehy" && dlazdica.kniha) ukazKnihu(dlazdica.kniha); // kniznica.js: rovno rozpísaná kniha
      else otvorCast(d.cast); // kniznica.js
    });
    obal.appendChild(dlazdica);
  }
  ukazObrazovku("domov"); // kniznica.js
}

// Riadky stavu: prvý tučne, ďalšie obyčajne
function vypisStav(prvok, riadky) {
  prvok.innerHTML = "";
  riadky.filter((r) => r).forEach((r, i) => {
    const div = document.createElement("div");
    if (i === 0) div.className = "hlavny";
    div.textContent = r;
    prvok.appendChild(div);
  });
}

// ----- Lekcie: koľko je hotových tento rok a ktorá je na rade -----
function stavLekciiDomov(prvok) {
  if (lekcieDo === 0) return "Lekcie začínajú v 3. ročníku."; // lekcie.js
  const od = Math.max(1, lekcieOd);
  let hotovych = 0;
  let naRade = null;
  for (let l = od; l <= lekcieDo; l++) {
    if (jeLekciaHotova(l)) hotovych++;
    else if (naRade === null) naRade = l;
  }
  const spolu = lekcieDo - od + 1;
  if (naRade === null) {
    vypisStav(prvok, ["✓ Všetky lekcie tohto roka sú splnené!", "Môžeš ich zopakovať a zbierať hviezdy."]);
  } else {
    vypisStav(prvok, [
      `Tento rok hotové ${hotovych} z ${spolu}`,
      `Na rade: lekcia ${naRade} (${LEKCIE[naRade - 1].nazov})`, // lekcie-obsah.js
    ]);
  }
}

// ----- Test rýchlosti: či beží, môj najlepší pokus a miesto v triede -----
function stavTestuDomov(prvok, dlazdica) {
  prvok.textContent = "Načítavam…";
  db.rpc("test_pre_ziaka", { p_kod: kodZiaka }).then(({ data, error }) => {
    if (error || !data) {
      prvok.textContent = "Stav testu sa nepodarilo načítať.";
      return;
    }
    udajeTestu = data;                     // test.js
    MIN_PRESNOST_TESTU = data.min_presnost;
    if (!data.test) {
      vypisStav(prvok, ["Teraz nebeží žiadny test."]);
      return;
    }
    const riadky = [`Beží do ${formatujDen(data.test.do)}`]; // test.js
    if (data.ja) {
      riadky.push(`Tvoj najlepší: ${data.ja.rychlost} slov/min`);
      if (data.trieda && data.trieda.miesto) riadky.push(`${data.trieda.miesto}. miesto v triede` + (data.trieda.miesto === 1 ? " 🥇" : ""));
    } else if (data.pokusov > 0) {
      riadky.push(`Zatiaľ nemáš započítaný pokus (presnosť aspoň ${data.min_presnost} %).`);
    } else {
      riadky.push("Ešte si ho neskúsil. Skús to!");
      dlazdica.classList.add("upozornenie");
    }
    vypisStav(prvok, riadky);
  });
}

// ----- Príbehy: kde pokračovať -----
function stavPribehovDomov(prvok, dlazdica) {
  if (knihyZiaka.length === 0) return "Zatiaľ tu nie sú žiadne knihy."; // kniznica.js
  const rozpisane = knihyZiaka.filter((k) => {
    const p = percentaKnihy(k);
    return p > 0 && p < 100;
  });
  if (rozpisane.length === 0) {
    const nedopisane = knihyZiaka.filter((k) => percentaKnihy(k) < 100).length;
    return nedopisane === 0 ? "🏆 Všetky knihy máš dopísané!" : `${sklonuj(nedopisane, "kniha", "knihy", "kníh")} na výber`;
  }

  // Prednosť má kniha, ktorú žiak písal naposledy (ak ešte nie je dopísaná)
  let kniha = rozpisane[0];
  try {
    const posledna = JSON.parse(localStorage.getItem(KLUC_POSLEDNA_KNIHA));
    if (posledna && posledna.ziak === znackaZiaka) kniha = rozpisane.find((k) => k.id === posledna.kniha) || kniha;
  } catch (chyba) {}

  const index = kniha.kapitoly.findIndex((k) => !jeDopisana(k));
  const kap = kniha.kapitoly[index];
  dlazdica.kniha = kniha;
  vypisStav(prvok, [
    `Pokračuj: ${kniha.nazov}`,
    `${nazovKapitoly(kap, index)} · dopísané ${percentaKapitoly(kap)} %`,
  ]);
}

// ----- Rekordy: rekordy školy, ktoré žiak drží, a najlepšie miesto v triede -----
function stavRekordovDomov(prvok) {
  prvok.textContent = "Načítavam…";
  db.rpc("rekordy_ziaka", { p_kod: kodZiaka }).then(({ data, error }) => {
    if (error || !data) {
      prvok.textContent = "Rekordy sa nepodarilo načítať.";
      return;
    }
    udajeRekordov = data; // rekordy.js
    const korun = data.slava_lekcii.filter((r) => r.moj).length + (data.rekord_testu && data.rekord_testu.moj ? 1 : 0);

    // Najlepšie miesto v triede tento rok (lekcie aj test)
    let najlepsie = null;
    for (const l of data.lekcie) {
      if (l.miesto_trieda && (!najlepsie || l.miesto_trieda < najlepsie.miesto)) {
        najlepsie = { miesto: l.miesto_trieda, co: `lekcia ${l.lekcia}` };
      }
    }
    if (data.test && data.test.miesto_trieda && (!najlepsie || data.test.miesto_trieda < najlepsie.miesto)) {
      najlepsie = { miesto: data.test.miesto_trieda, co: "test rýchlosti" };
    }

    const riadky = [];
    if (korun > 0) riadky.push(`👑 Držíš ${sklonuj(korun, "rekord", "rekordy", "rekordov")} školy!`);
    if (najlepsie) riadky.push(`Najlepšie miesto v triede: ${najlepsie.miesto}.` + (najlepsie.miesto === 1 ? " 🥇" : "") + ` (${najlepsie.co})`);
    if (riadky.length === 0) riadky.push("Zatiaľ nemáš miesto v rebríčku.", "Napíš lekciu alebo test!");
    vypisStav(prvok, riadky);
  });
}

// ----- Moje výsledky: posledný výsledok a osobný rekord -----
function stavVysledkovDomov(prvok) {
  const vysledky = nacitajVysledky(); // vysledky.js
  if (vysledky.length === 0) return "Zatiaľ tu nič nie je. Dopíš prvý text!";
  const posledny = vysledky[vysledky.length - 1];
  vypisStav(prvok, [
    `Naposledy: ${posledny.rychlost} slov/min, ${posledny.presnost} %`,
    `Osobný rekord: ${zhrnutie(vysledky).rekord} slov/min`,
  ]);
}
