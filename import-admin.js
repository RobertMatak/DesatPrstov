// ===== Import žiakov zo zoznamu z EduPage (fáza 20.1) =====
// Učiteľ nahrá PDF zoznamu skupiny z EduPage alebo vloží skopírovaný text (z PDF či Excelu).
// Všetko sa spracuje len v jeho prehliadači: do databázy ide iba „Meno P.“
// (krstné mená + prvé písmeno priezviska), celé priezviská sa nikam neposielajú.
//
// Zo zoznamu sa zistí aj trieda („5.D - 1. Skupina“ → 5.D; skupina sa nerozlišuje).
// Zoznam ďalšej skupiny tej istej triedy sa pridá k žiakom, ktorí už v triede sú.
// Pred uložením ukáže náhľad, kde sa dajú mená opraviť a žiaci odškrtnúť.

let importovani = []; // { meno, priezvisko, vybrany, uzJe }

// ----- 1) Text z PDF (knižnica pdf.js sa načíta až pri prvom PDF) -----
function nacitajPdfKniznicu() {
  if (window.pdfjsLib) return Promise.resolve();
  return new Promise((ok, chyba) => {
    const s = document.createElement("script");
    s.src = "pdf.min.js";
    s.onload = () => {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js";
      ok();
    };
    s.onerror = () => chyba(new Error("Knižnicu na čítanie PDF sa nepodarilo načítať."));
    document.head.appendChild(s);
  });
}

// Text PDF po riadkoch (podľa polohy na stránke: zhora nadol, zľava doprava)
async function textZPdf(subor) {
  await nacitajPdfKniznicu();
  // isEvalSupported: false – ochrana pred škodlivým PDF (CVE-2024-4367), fáza 22
  const pdf = await window.pdfjsLib.getDocument({ data: await subor.arrayBuffer(), isEvalSupported: false }).promise;
  const riadky = [];
  for (let c = 1; c <= pdf.numPages; c++) {
    const strana = await pdf.getPage(c);
    const obsah = await strana.getTextContent();
    const poRiadkoch = new Map();
    for (const kus of obsah.items) {
      if (!kus.str.trim()) continue;
      const y = Math.round(kus.transform[5] / 3) * 3; // malé rozdiely výšky = ten istý riadok
      if (!poRiadkoch.has(y)) poRiadkoch.set(y, []);
      poRiadkoch.get(y).push({ x: kus.transform[4], text: kus.str });
    }
    [...poRiadkoch.entries()]
      .sort((a, b) => b[0] - a[0])
      .forEach(([, kusy]) => riadky.push(kusy.sort((a, b) => a.x - b.x).map((k) => k.text.trim()).join("\t")));
  }
  return riadky.join("\n");
}

// ----- 2) Rozpoznanie triedy a žiakov z textu -----
const TRIEDA = /([1-9])\s*\.\s*([A-Za-z]{1,3})\b/;

function rozpoznajZoznam(text) {
  // Trieda z hlavičky („5.D - 1. Skupina“ → 5.D), inak z riadkov žiakov
  const hlavicka = text.match(/([1-9])\s*\.\s*([A-Za-z]{1,3})\s*[-–]\s*[1-9]\s*\.\s*skupina/i);
  let trieda = hlavicka ? { rocnik: Number(hlavicka[1]), pismeno: hlavicka[2].toUpperCase() } : null;

  const ziaci = [];
  const riadky = text.split(/\r?\n/).map((r) => r.trim()).filter((r) => r);

  // a) Tabuľka s oddelenými stĺpcami (Excel, PDF): hlavička Priezvisko / Meno
  const iHlavicky = riadky.findIndex((r) => /priezvisko/i.test(r) && /meno/i.test(r) && r.includes("\t"));
  if (iHlavicky >= 0) {
    const vsetky = riadky[iHlavicky].split("\t").map((x) => x.trim().toLowerCase());
    // Stĺpec s poradovým číslom (#, č., p. č.) vynecháme
    const sCislom = /^(#|č\.?|p\.\s*č\.?|poradie)$/.test(vsetky[0] || "");
    const stlpce = sCislom ? vsetky.slice(1) : vsetky;
    const iPriezvisko = stlpce.findIndex((x) => x.startsWith("priezvisko"));
    const iMeno = stlpce.findIndex((x) => x.startsWith("meno"));
    const iTrieda = stlpce.findIndex((x) => x.startsWith("trieda"));
    for (const r of riadky.slice(iHlavicky + 1)) {
      let bunky = r.split("\t").map((x) => x.trim()).filter((x) => x);
      // Poradové číslo: samostatná bunka („10.“), alebo zlepené s prvou bunkou („10. Novák“)
      if (/^\d+\.?$/.test(bunky[0])) bunky.shift();
      else if (bunky[0]) bunky[0] = bunky[0].replace(/^\d+\.\s*/, "");
      // Viac buniek ako stĺpcov: dve krstné mená rozdelené do dvoch kúskov
      const navyse = bunky.length - stlpce.length;
      if (navyse > 0 && iMeno >= 0) {
        bunky = [...bunky.slice(0, iMeno), bunky.slice(iMeno, iMeno + navyse + 1).join(" "), ...bunky.slice(iMeno + navyse + 1)];
      }
      const priezvisko = bunky[iPriezvisko] || "";
      const meno = bunky[iMeno] || "";
      if (!priezvisko || !meno || !/^\p{L}/u.test(priezvisko) || !/^\p{L}/u.test(meno)) continue;
      ziaci.push({ priezvisko, meno });
      if (!trieda && iTrieda >= 0) {
        const t = (bunky[iTrieda] || "").match(TRIEDA);
        if (t) trieda = { rocnik: Number(t[1]), pismeno: t[2].toUpperCase() };
      }
    }
  }

  // b) Obyčajný text: „1. Priezvisko Meno [Meno2] 5.D“ (aj keď je všetko v jednom riadku)
  if (ziaci.length === 0) {
    const cely = riadky.join(" ").replace(/\s+/g, " ");
    // priezvisko a mená sú len slová z písmen (nie „Skupina · Informatika“ z hlavičky)
    const vzor = /(?:^|\s)\d{1,2}\.\s+(\p{L}[\p{L}'-]*)\s+((?:\p{L}[\p{L}'-]*\s+){0,2}\p{L}[\p{L}'-]*)\s+([1-9]\s*\.\s*[A-Za-z]{1,3})(?=\s+\d{1,2}\.\s|\s*$)/gu;
    for (const z of cely.matchAll(vzor)) {
      ziaci.push({ priezvisko: z[1], meno: z[2].trim() });
      if (!trieda) {
        const t = z[3].match(TRIEDA);
        trieda = { rocnik: Number(t[1]), pismeno: t[2].toUpperCase() };
      }
    }
  }

  // c) Bez čísel a triedy: „Priezvisko Meno“ na riadok (napr. vlastný zoznam)
  if (ziaci.length === 0) {
    for (const r of riadky) {
      const casti = r.split(/[\t ]+/).filter((c) => /^\p{L}[\p{L}'-]*$/u.test(c));
      if (casti.length >= 2 && casti.length <= 4 && casti.length === r.split(/[\t ]+/).length) {
        ziaci.push({ priezvisko: casti[0], meno: casti.slice(1).join(" ") });
      }
    }
  }

  if (!trieda) {
    const t = text.match(TRIEDA);
    if (t) trieda = { rocnik: Number(t[1]), pismeno: t[2].toUpperCase() };
  }
  return { trieda, ziaci };
}

// ----- 3) Meno v aplikácii: krstné mená + začiatočné písmeno priezviska -----
// Ch je v slovenčine jedno písmeno, preto „Chovanová“ → „Ch.“
function zaciatokPriezviska(priezvisko, dlzka) {
  const znaky = Array.from(priezvisko);
  let kolko = dlzka;
  if (/^ch/i.test(priezvisko)) kolko += 1; // „Ch“ sa ráta ako jedno písmeno
  const kus = znaky.slice(0, kolko).join("");
  return kus.charAt(0).toUpperCase() + kus.slice(1).toLowerCase();
}

// Mená pre celý zoznam: pri zhode („Jana K.“ dvakrát) sa pridáva ďalšie písmeno priezviska
function menaPreZoznam(ziaci, existujuce) {
  const dlzky = ziaci.map(() => 1);
  const meno = (z, i) => `${z.meno} ${zaciatokPriezviska(z.priezvisko, dlzky[i])}.`;
  for (let kolo = 0; kolo < 6; kolo++) {
    const pocty = {};
    ziaci.forEach((z, i) => { const m = meno(z, i); pocty[m] = (pocty[m] || 0) + 1; });
    let zmena = false;
    ziaci.forEach((z, i) => {
      const dalsie = Array.from(z.priezvisko).length > dlzky[i];
      if (pocty[meno(z, i)] > 1 && dalsie) {
        dlzky[i]++;
        zmena = true;
      }
    });
    if (!zmena) break;
  }
  return ziaci.map((z, i) => {
    const m = meno(z, i);
    return { meno: m, uzJe: existujuce.includes(m) };
  });
}

// ----- 4) Okno importu -----
function otvorImport() {
  $("importText").value = "";
  $("importSubor").value = "";
  $("importNahlad").classList.add("skryty");
  $("importStav").textContent = "";
  importovani = [];
  $("oknoImportu").classList.remove("skryty");
}

function zavriImport() {
  $("oknoImportu").classList.add("skryty");
  $("importText").value = ""; // osobné údaje nenecháme ležať v stránke
  importovani = [];
}

async function spracujImport() {
  const stav = $("importStav");
  let text = $("importText").value;
  const subor = $("importSubor").files[0];
  try {
    if (subor) {
      stav.textContent = "Čítam PDF…";
      text = /\.pdf$/i.test(subor.name) ? await textZPdf(subor) : await subor.text();
    }
  } catch (chyba) {
    stav.textContent = "Súbor sa nepodarilo prečítať: " + chyba.message;
    return;
  }
  if (!text.trim()) {
    stav.textContent = "Nahraj PDF zo EduPage alebo vlož skopírovaný zoznam.";
    return;
  }

  const { trieda, ziaci: zoznam } = rozpoznajZoznam(text);
  if (zoznam.length === 0) {
    stav.textContent = "V zozname som nenašiel žiakov. Skús nahrať PDF priamo z EduPage, alebo vložiť riadky „Priezvisko Meno“.";
    $("importNahlad").classList.add("skryty");
    return;
  }
  stav.textContent = "";

  // Trieda: z hlavičky zoznamu, inak vybraná trieda
  const t = trieda || (vybranaTrieda && vybranaTrieda.rocnik
    ? { rocnik: vybranaTrieda.rocnik, pismeno: vybranaTrieda.pismeno }
    : { rocnik: "", pismeno: "" });
  $("importRocnik").value = t.rocnik || "";
  $("importPismeno").value = t.pismeno || "";

  importovani = zoznam.map((z) => ({ ...z, vybrany: true }));
  await obnovNahladImportu();
  $("importNahlad").classList.remove("skryty");
}

// Cieľová trieda podľa polí v náhľade (existujúca alebo nová)
function cielovaTrieda() {
  const rocnik = Number($("importRocnik").value);
  const pismeno = $("importPismeno").value;
  if (!rocnik || !jeSpravnePismeno(pismeno)) return null; // admin.js
  const udaje = udajeTriedy(rocnik, pismeno); // admin.js
  return { ...udaje, existujuca: triedy.find((x) => x.nazov === udaje.nazov) || null };
}

async function obnovNahladImportu() {
  const ciel = cielovaTrieda();
  let existujuce = [];
  if (ciel && ciel.existujuca) {
    const { data } = await db.from("ziaci").select("meno").eq("trieda_id", ciel.existujuca.id);
    existujuce = (data || []).map((z) => z.meno);
  }
  $("importCiel").textContent = !ciel ? "Doplň ročník a písmeno triedy."
    : ciel.existujuca ? `Žiaci sa pridajú do existujúcej triedy ${ciel.nazov}.`
    : `Vytvorí sa nová trieda ${ciel.nazov}.`;

  const mena = menaPreZoznam(importovani, existujuce);
  const telo = $("importRiadky");
  telo.innerHTML = "";
  importovani.forEach((z, i) => {
    z.uzJe = mena[i].uzJe;
    if (z.upravene === undefined) z.menoVAplikacii = mena[i].meno;
    if (z.uzJe && z.upravene === undefined) z.vybrany = false;

    const tr = document.createElement("tr");
    const vyber = document.createElement("input");
    vyber.type = "checkbox";
    vyber.checked = z.vybrany;
    vyber.addEventListener("change", () => { z.vybrany = vyber.checked; aktualizujPocetImportu(); });
    const meno = document.createElement("input");
    meno.value = z.menoVAplikacii;
    meno.maxLength = MAX_DLZKA_MENA; // admin.js
    meno.addEventListener("input", () => { z.menoVAplikacii = meno.value; z.upravene = true; });
    const pozn = document.createElement("span");
    pozn.className = "sivy";
    pozn.textContent = z.uzJe ? "už je v triede" : "";

    for (const prvok of [vyber, meno, pozn]) {
      const td = document.createElement("td");
      td.appendChild(prvok);
      tr.appendChild(td);
    }
    telo.appendChild(tr);
  });
  aktualizujPocetImportu();
}

function aktualizujPocetImportu() {
  const n = importovani.filter((z) => z.vybrany).length;
  $("potvrditImport").textContent = `Importovať ${n} ${n === 1 ? "žiaka" : "žiakov"}`;
  $("potvrditImport").disabled = n === 0;
}

async function potvrdImport() {
  const ciel = cielovaTrieda();
  if (!ciel) return ukazHlasku("Doplň ročník a písmeno triedy (1 až 3 písmená bez diakritiky).", true);
  const mena = importovani.filter((z) => z.vybrany).map((z) => z.menoVAplikacii.trim().replace(/\s+/g, " "));
  if (mena.some((m) => !m)) return ukazHlasku("Niektorý vybraný žiak nemá meno.", true);

  let trieda = ciel.existujuca;
  if (!trieda) {
    const { data, error } = await db.from("triedy")
      .insert({ rocnik: ciel.rocnik, pismeno: ciel.pismeno, nazov: ciel.nazov }).select().single();
    if (error) return ukazHlasku(popisChyby(error), true);
    trieda = data;
  }
  const { error } = await db.from("ziaci").insert(mena.map((meno) => ({ trieda_id: trieda.id, meno })));
  if (error) return ukazHlasku(popisChyby(error), true);

  zavriImport();
  vybranaTrieda = trieda;
  zapamataj("trieda", trieda.id); // admin.js
  prepniZalozku("spravaZiakov");
  const n = mena.length;
  const pribudli = n === 1 ? "pribudol 1 žiak" : n <= 4 ? `pribudli ${n} žiaci` : `pribudlo ${n} žiakov`;
  ukazHlasku(`Do triedy ${ciel.nazov} ${pribudli}. ` +
    "Kódy sú vygenerované, kartičky vytlačíš tlačidlom Vytlačiť kartičky.");
  await nacitajTriedy();
}

$("importZiakov").addEventListener("click", otvorImport);
$("zavrietImport").addEventListener("click", zavriImport);
$("spracovatImport").addEventListener("click", () => sTlacidlom($("spracovatImport"), spracujImport));
$("potvrditImport").addEventListener("click", () => sTlacidlom($("potvrditImport"), potvrdImport));
$("importSubor").addEventListener("change", () => { if ($("importSubor").files[0]) sTlacidlom($("spracovatImport"), spracujImport); });
for (const id of ["importRocnik", "importPismeno"]) {
  $(id).addEventListener("change", obnovNahladImportu);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("oknoImportu").classList.contains("skryty")) zavriImport();
});
