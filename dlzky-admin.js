// ===== Nastavenia ročníkov: dĺžka, potrebná presnosť a lekcie =====
// Pre každý ročník 1–9:
//   - počet slov, ktorý žiak napíše v jednom úryvku,
//   - presnosť (%), ktorú potrebuje na postup v knihe a na splnenie cvičenia v lekcii,
//   - lekcie od–do: „do“ = najvyššia prístupná lekcia, „od“ = lekcie na tento rok
//     (nižšie sú na opakovanie). 0–0 = ročník lekcie nemá.
// Ukladá sa do tabuľky dlzky_rocnikov (každý učiteľ má vlastné).
// Keď ročník nemá uloženú hodnotu, platí predvolená (rovnaká ako v databáze).

const PREDVOLENE_DLZKY = [6, 8, 10, 15, 20, 25, 30, 40, 50];         // ročníky 1. až 9.
const PREDVOLENE_PRESNOSTI = [80, 80, 85, 85, 90, 90, 90, 90, 90];  // ročníky 1. až 9.
const PREDVOLENE_LEKCIE_OD = [0, 0, 1, 4, 8, 10, 12, 14, 16];       // rovnaké ako v databáze (faza9.sql)
const PREDVOLENE_LEKCIE_DO = [0, 0, 4, 8, 10, 12, 14, 16, 18];
const MAX_LEKCIA = 18;
const MIN_SLOV = 3;
const MAX_SLOV = 200;
const MIN_PRESNOST = 50;
const MAX_PRESNOST = 100;

let dlzky = [...PREDVOLENE_DLZKY];          // dlzky[0] = 1. ročník … dlzky[8] = 9. ročník
let presnosti = [...PREDVOLENE_PRESNOSTI];
let lekcieOd = [...PREDVOLENE_LEKCIE_OD];
let lekcieDo = [...PREDVOLENE_LEKCIE_DO];
let priemeryRocnikov = []; // { skolsky_rok, rocnik, ziakov, rychlost, presnost, najslabsi, najlepsi } (faza20.sql)
const MIN_ZIAKOV_PRIEMERU = 3; // menej žiakov s výsledkami = „zatiaľ málo výsledkov“

async function nacitajDlzky() {
  let { data, error } = await db.from("dlzky_rocnikov").select("rocnik, slov, presnost, lekcie_od, lekcie_do");
  if (error && error.code === "42703") {
    // Databáza ešte bez lekcií (nespustený faza9.sql): aspoň dĺžky a presnosť
    ({ data, error } = await db.from("dlzky_rocnikov").select("rocnik, slov, presnost"));
    ukazHlasku("V databáze ešte chýbajú lekcie: spusti v Supabase súbor faza9.sql.", true);
  }
  if (error) return ukazHlasku(popisChyby(error), true);

  dlzky = [...PREDVOLENE_DLZKY];
  presnosti = [...PREDVOLENE_PRESNOSTI];
  lekcieOd = [...PREDVOLENE_LEKCIE_OD];
  lekcieDo = [...PREDVOLENE_LEKCIE_DO];
  for (const riadok of data) {
    const i = riadok.rocnik - 1;
    dlzky[i] = riadok.slov;
    if (riadok.presnost) presnosti[i] = riadok.presnost;
    if (riadok.lekcie_od !== null && riadok.lekcie_od !== undefined) lekcieOd[i] = riadok.lekcie_od;
    if (riadok.lekcie_do !== null && riadok.lekcie_do !== undefined) lekcieDo[i] = riadok.lekcie_do;
  }
  await nacitajPriemery();
  vykresliDlzky();
}

// Priemery ročníkov po školských rokoch (bez faza20.sql ostanú prázdne)
async function nacitajPriemery() {
  const { data, error } = await db.rpc("priemery_rocnikov");
  priemeryRocnikov = error || !data ? [] : data;
  const vyber = $("rokPriemerov");
  const predtym = vyber.value;
  const roky = [...new Set([terajsiSkolskyRok().nazov, ...priemeryRocnikov.map((p) => p.skolsky_rok)])] // testy-admin.js
    .sort().reverse();
  vyber.innerHTML = "";
  for (const rok of roky) vyber.appendChild(new Option(rok, rok));
  if (roky.includes(predtym)) vyber.value = predtym;
}

// Zmena roka: prekreslia sa len bunky priemerov (rozpísané zmeny v tabuľke ostanú)
$("rokPriemerov").addEventListener("change", () => {
  document.querySelectorAll(".nastavenia-rocnikov tbody tr").forEach((tr, i) => {
    tr.querySelector(".priemer-rocnika").replaceWith(bunkaPriemeru(i + 1, tr.querySelector(".pole-slov")));
  });
});

// Bunka s priemerom ročníka: priemer, rozsah, počet žiakov a návrh dĺžky úryvku
function bunkaPriemeru(rocnik, poleSlov) {
  const td = document.createElement("td");
  td.className = "priemer-rocnika";
  const p = priemeryRocnikov.find((x) => x.skolsky_rok === $("rokPriemerov").value && x.rocnik === rocnik);
  if (!p || p.ziakov < MIN_ZIAKOV_PRIEMERU) {
    td.innerHTML = `<span class="sivy">${p ? "zatiaľ málo výsledkov" : "–"}</span>`;
    return td;
  }
  const hlavny = document.createElement("b");
  hlavny.textContent = `${desatinne(p.rychlost)} slov/min · ${desatinne(p.presnost)} %`; // urovne.js
  const rozsah = document.createElement("small");
  rozsah.textContent = `${desatinne(p.najslabsi)}–${desatinne(p.najlepsi)} slov/min · ${p.ziakov} žiakov`;
  // Návrh: úryvok na približne minútu písania = toľko slov, koľko ročník napíše za minútu
  const navrh = Math.min(MAX_SLOV, Math.max(MIN_SLOV, Math.round(p.rychlost)));
  const tlacidlo = document.createElement("button");
  tlacidlo.className = "druhotne male";
  tlacidlo.textContent = `Návrh: ${navrh} slov`;
  tlacidlo.title = "Úryvok na približne minútu písania. Klikni a prevezmi do stĺpca Slov (potom ulož).";
  tlacidlo.disabled = Number(poleSlov.value) === navrh;
  tlacidlo.addEventListener("click", () => {
    poleSlov.value = navrh;
    poleSlov.classList.add("zmenene");
    tlacidlo.disabled = true;
  });
  td.append(hlavny, rozsah, tlacidlo);
  return td;
}

function vytvorPole(hodnota, min, max, trieda) {
  const pole = document.createElement("input");
  pole.type = "number";
  pole.min = min;
  pole.max = max;
  pole.value = hodnota;
  pole.className = trieda;
  return pole;
}

// Tabuľka: hlavička (názov stĺpca a pod ním krátke vysvetlenie) a riadok pre každý ročník
function vykresliDlzky() {
  const kontajner = $("dlzkyRocnikov");
  kontajner.innerHTML = "";
  const tabulka = document.createElement("table");
  tabulka.className = "nastavenia-rocnikov";

  const hlavicka = document.createElement("tr");
  for (const [nazov, popis] of [
    ["Ročník", ""],
    ["Slov", "koľko slov žiak napíše naraz"],
    ["Presnosť", "potrebná na postup v knihe a na splnenie cvičenia v lekcii"],
    ["Lekcie od–do", "lekcie na tento rok; nižšie sú na opakovanie, vyššie zamknuté; 0–0 = žiadne"],
    ["Priemer žiakov", "náhodné texty, knihy a testy (bez lekcií); rozsah od najslabšieho po najlepšieho"],
  ]) {
    const th = document.createElement("th");
    const b = document.createElement("b");
    b.textContent = nazov;
    const vysvetlenie = document.createElement("small");
    vysvetlenie.textContent = popis;
    th.append(b, vysvetlenie);
    hlavicka.appendChild(th);
  }
  const thead = document.createElement("thead");
  thead.appendChild(hlavicka);
  const tbody = document.createElement("tbody");

  // Pomôcka: bunka <td> s obsahom
  const bunka = (...obsah) => {
    const td = document.createElement("td");
    td.append(...obsah);
    return td;
  };

  for (let i = 0; i < 9; i++) {
    const tr = document.createElement("tr");
    const poleSlov = vytvorPole(dlzky[i], MIN_SLOV, MAX_SLOV, "pole-slov");
    tr.append(
      bunka(`${i + 1}.`),
      bunka(poleSlov),
      bunka(vytvorPole(presnosti[i], MIN_PRESNOST, MAX_PRESNOST, "pole-presnost"), " %"),
      bunka(vytvorPole(lekcieOd[i], 0, MAX_LEKCIA, "pole-lekcie-od"), " – ",
            vytvorPole(lekcieDo[i], 0, MAX_LEKCIA, "pole-lekcie-do")),
      bunkaPriemeru(i + 1, poleSlov),
    );
    tbody.appendChild(tr);
  }
  tabulka.append(thead, tbody);
  kontajner.appendChild(tabulka);
}

// Potrebná presnosť pre vybranú triedu (používa aj vysledky-admin.js)
function potrebnaPresnostTriedy() {
  return vybranaTrieda && vybranaTrieda.rocnik ? presnosti[vybranaTrieda.rocnik - 1] : 90;
}

// Popis pod filtrom náhodných textov: koľko slov píše ročník a akú presnosť potrebuje
function popisRocnika(rocnik) {
  const i = rocnik - 1;
  const lekcie = lekcieDo[i] === 0 ? "Lekcie zatiaľ nemá." : `Robí lekcie ${lekcieOd[i]}–${lekcieDo[i]}.`;
  return `${rocnik}. ročník píše úryvky po približne ${dlzky[i]} slovách, ` +
    `v knihách a lekciách potrebuje presnosť aspoň ${presnosti[i]} %. ${lekcie}`;
}

$("ulozitDlzky").addEventListener("click", () => {
  sTlacidlom($("ulozitDlzky"), async () => {
    const noveDlzky = [...document.querySelectorAll("#dlzkyRocnikov .pole-slov")].map((p) => Number(p.value));
    const novePresnosti = [...document.querySelectorAll("#dlzkyRocnikov .pole-presnost")].map((p) => Number(p.value));
    const noveOd = [...document.querySelectorAll("#dlzkyRocnikov .pole-lekcie-od")].map((p) => Number(p.value));
    const noveDo = [...document.querySelectorAll("#dlzkyRocnikov .pole-lekcie-do")].map((p) => Number(p.value));

    if (noveDlzky.some((n) => !Number.isInteger(n) || n < MIN_SLOV || n > MAX_SLOV)) {
      return ukazHlasku(`Počet slov musí byť celé číslo od ${MIN_SLOV} do ${MAX_SLOV}.`, true);
    }
    if (novePresnosti.some((n) => !Number.isInteger(n) || n < MIN_PRESNOST || n > MAX_PRESNOST)) {
      return ukazHlasku(`Presnosť musí byť celé číslo od ${MIN_PRESNOST} do ${MAX_PRESNOST} %.`, true);
    }
    const zlaLekcia = (n) => !Number.isInteger(n) || n < 0 || n > MAX_LEKCIA;
    if (noveOd.some(zlaLekcia) || noveDo.some(zlaLekcia)) {
      return ukazHlasku(`Lekcie musia byť celé čísla od 0 do ${MAX_LEKCIA} (0 = žiadne).`, true);
    }
    const zlyRozsah = noveOd.findIndex((od, i) => od > noveDo[i] || (od === 0 && noveDo[i] > 0));
    if (zlyRozsah >= 0) {
      return ukazHlasku(`${zlyRozsah + 1}. ročník: lekcie „od“ musí byť aspoň 1 a najviac „do“ (napr. 8–10). ` +
        "Ak ročník lekcie nemá, zadaj 0–0.", true);
    }

    // upsert = vlož nový riadok, alebo uprav existujúci (ak už ročník má hodnotu)
    const { data: prihlasenie } = await db.auth.getSession();
    const riadky = noveDlzky.map((slov, i) => ({
      ucitel_id: prihlasenie.session.user.id,
      rocnik: i + 1,
      slov,
      presnost: novePresnosti[i],
      lekcie_od: noveOd[i],
      lekcie_do: noveDo[i],
    }));
    const { error } = await db.from("dlzky_rocnikov").upsert(riadky);
    if (error) return ukazHlasku(popisChyby(error), true);

    dlzky = noveDlzky;
    presnosti = novePresnosti;
    lekcieOd = noveOd;
    lekcieDo = noveDo;
    vykresliTexty(); // texty-admin.js: popis pod filtrom ročníkov
    ukazHlasku("Nastavenia ročníkov sú uložené. Žiaci ich dostanú pri ďalšom prihlásení alebo obnovení stránky.");
    if (vybranaTrieda) vykresliAnalyzu(); // vysledky-admin.js: upozornenia „zasekol sa“ podľa novej presnosti
  });
});
