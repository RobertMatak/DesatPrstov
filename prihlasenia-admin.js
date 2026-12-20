// ===== Desať Prstov – záznam prihlásení žiakov a školské siete (fáza 23) =====
// Žiak pri otvorení aplikácie zapíše: čas, škola / mimo školy, prehliadač
// a náhodné označenie zariadenia (supabase/faza23.sql). Tu ich učiteľ vidí:
//  - pri žiakovi tabuľka „Prihlásenia“,
//  - nad výsledkami triedy upozornenie, ak sa z jedného zariadenia mimo školy
//    prihlásili viacerí žiaci (súrodenci, alebo jeden píše za druhého),
//  - v Nastaveniach správa školských sietí.

let pridatSietMozne = false; // dá sa aktuálna sieť pridať (nie je ešte uložená)?
let zdielaneZariadenia = []; // [{ zariadenie, ziaci: [{ id, meno, trieda, trieda_id }], posledne }]

// Zariadenie skrátime na 4 znaky – na rozlíšenie stačí a lepšie sa číta
const kratkeZariadenie = (z) => (z ? z.slice(0, 4) : "–");

// Databáza ešte bez faza23.sql? Potom sekcie potichu skryjeme.
const chybaBezFazy23 = (chyba) => chyba && (chyba.code === "42P01" || chyba.code === "PGRST202" || chyba.code === "PGRST205");

function textZiakov(ziaci) {
  return ziaci.map((z) => `${z.meno} (${z.trieda})`).join(", ");
}


// ----- Upozornenie nad výsledkami triedy -----
async function nacitajUpozorneniaPrihlaseni() {
  const { data, error } = await db.rpc("zdielane_zariadenia");
  zdielaneZariadenia = error ? [] : data || [];
  if (error && !chybaBezFazy23(error)) console.warn("zdielane_zariadenia:", error.message);
  vykresliUpozorneniaPrihlaseni();
  if (vybranyZiak) vykresliPrihlaseniaZiaka(vybranyZiak); // aby sa ⚠️ ukázal aj v tabuľke žiaka
}

function vykresliUpozorneniaPrihlaseni() {
  const box = $("upozorneniePrihlaseni");
  const tejtoTriedy = vybranaTrieda
    ? zdielaneZariadenia.filter((d) => d.ziaci.some((z) => z.trieda_id === vybranaTrieda.id))
    : [];
  box.classList.toggle("skryty", tejtoTriedy.length === 0);
  box.innerHTML = "";
  if (tejtoTriedy.length === 0) return;

  const nadpis = document.createElement("strong");
  nadpis.textContent = "⚠️ Z jedného zariadenia mimo školy sa prihlásili viacerí žiaci";
  const vysvetlenie = document.createElement("p");
  vysvetlenie.className = "sivy";
  vysvetlenie.textContent = "Môžu to byť súrodenci alebo kamaráti pri jednom počítači – ale aj to, že jeden píše za druhého.";
  const zoznam = document.createElement("ul");
  for (const d of tejtoTriedy) {
    const li = document.createElement("li");
    li.textContent = `Zariadenie ${kratkeZariadenie(d.zariadenie)}: ${textZiakov(d.ziaci)} – naposledy ${formatujDatum(d.posledne)} `;
    // Fáza 24: napr. po skúšaní na vlastnom počítači
    li.appendChild(tlacidlo("Zmazať záznamy zariadenia", "nebezpecne", () => zmazPrihlasenia( // admin.js
      `Zmazať všetky prihlásenia zo zariadenia ${kratkeZariadenie(d.zariadenie)} (${textZiakov(d.ziaci)})?\n` +
      "Hodí sa to, keď si sa za žiakov prihlasoval sám, napríklad pri skúšaní.",
      (dotaz) => dotaz.eq("zariadenie", d.zariadenie))));
    zoznam.appendChild(li);
  }
  box.append(nadpis, vysvetlenie, zoznam);
}


// ----- Mazanie prihlásení (fáza 24) -----
async function zmazPrihlasenia(otazka, filter) {
  if (!confirm(otazka)) return;
  const { error } = await filter(db.from("prihlasenia").delete());
  if (error) return ukazHlasku(popisChyby(error), true);
  ukazHlasku("Prihlásenia sú zmazané.");
  await nacitajUpozorneniaPrihlaseni(); // prekreslí aj tabuľku žiaka
}

$("zmazatPrihlasenia").addEventListener("click", () => {
  if (!vybranyZiak) return;
  const ziak = vybranyZiak;
  zmazPrihlasenia(`Zmazať všetky prihlásenia žiaka ${ziak.meno}?`, (dotaz) => dotaz.eq("ziak_id", ziak.id));
});

// ----- Tabuľka prihlásení pri žiakovi -----
let poradiePrihlaseni = 0; // ak učiteľ rýchlo preklikáva žiakov, vykreslíme len posledného

async function vykresliPrihlaseniaZiaka(ziak) {
  const kontajner = $("prihlaseniaKontajner");
  if (!ziak) {
    kontajner.classList.add("skryty");
    return;
  }
  const moje = ++poradiePrihlaseni;
  const dotaz = (stlpce) => db
    .from("prihlasenia")
    .select(stlpce)
    .eq("ziak_id", ziak.id)
    .order("cas", { ascending: false })
    .limit(100);
  const STLPCE = "id, cas, posledne, miesto, siet, prehliadac, zariadenie";
  let { data, error } = await dotaz(STLPCE + ", znacka");          // fáza 28: značka siete
  if (error && error.code === "42703") ({ data, error } = await dotaz(STLPCE)); // ešte bez faza28.sql
  if (moje !== poradiePrihlaseni) return;
  if (error) {
    kontajner.classList.add("skryty");
    if (!chybaBezFazy23(error)) ukazHlasku(popisChyby(error), true);
    return;
  }
  kontajner.classList.remove("skryty");
  $("ziadnePrihlasenia").classList.toggle("skryty", data.length > 0);
  $("zmazatPrihlasenia").classList.toggle("skryty", data.length === 0);

  const telo = $("prihlaseniaRiadky");
  telo.innerHTML = "";
  for (const p of data) {
    const tr = document.createElement("tr");
    const odDo = formatujDatum(p.cas) +
      (new Date(p.posledne) - new Date(p.cas) > 60000
        ? " – " + new Date(p.posledne).toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" })
        : "");
    const miesto = p.miesto === "skola" ? "🏫 škola" + (p.siet ? ` (${p.siet})` : "") : "🏠 mimo školy";
    for (const obsah of [odDo, miesto, p.prehliadac || "–", kratkeZariadenie(p.zariadenie)]) {
      const td = document.createElement("td");
      td.textContent = obsah;
      tr.appendChild(td);
    }
    // To isté zariadenie mimo školy použili aj iní žiaci?
    const zdielane = p.miesto === "mimo" && zdielaneZariadenia.find((d) => d.zariadenie === p.zariadenie);
    if (zdielane) {
      tr.className = "prihlasenie-zdielane";
      const ini = zdielane.ziaci.filter((z) => z.id !== ziak.id);
      const pozn = document.createElement("div");
      pozn.className = "dovod-kontroly";
      pozn.textContent = "⚠️ z tohto zariadenia aj: " + textZiakov(ini);
      tr.children[3].appendChild(pozn);
    }
    // Fáza 28: 🏫 Toto je škola – len pri prihlásení mimo školy, ktoré má značku siete
    const akcie = document.createElement("td");
    akcie.className = "akcie";
    if (p.miesto === "mimo" && p.znacka) {
      akcie.appendChild(tlacidlo("🏫 Toto je škola", "", () => oznacSkolu(p, ziak))); // admin.js
    }
    tr.appendChild(akcie);
    telo.appendChild(tr);
  }
}


// ----- Fáza 28: 🏫 Toto je škola (sieť z prihlásenia žiaka) -----
async function oznacSkolu(p, ziak) {
  const nazov = prompt(
    `Prihlásenie žiaka ${ziak.meno} (${formatujDatum(p.cas)}) bolo zo školy?\n\n` +
    "Sieť, z ktorej sa prihlásil, sa uloží ako školská. Všetky prihlásenia tvojich žiakov z nej " +
    "(aj tie doterajšie) sa zmenia na „škola“.\n\nAko ju nazveš? (napr. Dončova – učebňa)",
    "Škola – sieť žiakov");
  if (nazov === null) return; // zrušené
  const { data, error } = await db.rpc("oznac_skolsku_siet", { p_prihlasenie: p.id, p_nazov: nazov.trim() });
  if (error) return ukazHlasku(popisChyby(error), true);
  if (!data || !data.ok) {
    const dovody = {
      bez_znacky: "Toto prihlásenie je staršie, sieť sa pri ňom ešte neukladala. Skús to pri novšom prihlásení.",
      nenajdene: "Prihlásenie sa nenašlo (možno ho medzitým niekto zmazal).",
      neprihlaseny: "Najprv sa over cez mobil (dvojstupňové overenie).",
    };
    return ukazHlasku(dovody[data && data.dovod] || "Sieť sa nepodarilo uložiť.", true);
  }
  const n = data.pocet;
  ukazHlasku(`Sieť „${data.nazov}“ je uložená ako školská. ` +
    (n === 1 ? "Zmenené 1 prihlásenie." : n >= 2 && n <= 4 ? `Zmenené ${n} prihlásenia.` : `Zmenených ${n} prihlásení.`));
  await nacitajUpozorneniaPrihlaseni(); // prekreslí aj tabuľku žiaka
  nacitajSkolskeSiete();               // počet sietí v Nastaveniach
}


// ----- Nastavenia → Školská sieť -----
async function nacitajSkolskeSiete() {
  const [siete, moja] = await Promise.all([
    db.from("skolske_siete").select("id, nazov, ip, vytvorene").order("vytvorene"),
    db.rpc("moja_siet"),
  ]);
  if (siete.error) {
    $("menuSietPopis").textContent = "najprv spusti faza23.sql";
    $("aktualnaSiet").textContent = chybaBezFazy23(siete.error)
      ? "V databáze ešte nie je fáza 23 – spusti v Supabase súbor supabase/faza23.sql."
      : popisChyby(siete.error);
    return;
  }

  const telo = $("zoznamSieti");
  telo.innerHTML = "";
  for (const s of siete.data) {
    const tr = document.createElement("tr");
    for (const obsah of [s.nazov, s.ip || "z prihlásenia žiaka", new Date(s.vytvorene).toLocaleDateString("sk-SK")]) {
      const td = document.createElement("td");
      td.textContent = obsah;
      tr.appendChild(td);
    }
    const akcie = document.createElement("td");
    akcie.className = "akcie";
    akcie.appendChild(tlacidlo("Odstrániť", "nebezpecne", async () => { // tlacidlo je z admin.js
      if (!confirm(`Odstrániť školskú sieť „${s.nazov}“? Prihlásenia z nej sa odteraz budú rátať ako „mimo školy“.`)) return;
      const { error } = await db.from("skolske_siete").delete().eq("id", s.id);
      if (error) return ukazHlasku(popisChyby(error), true);
      await nacitajSkolskeSiete();
    }));
    tr.appendChild(akcie);
    telo.appendChild(tr);
  }
  $("ziadneSiete").classList.toggle("skryty", siete.data.length > 0);
  $("zoznamSieti").closest("table").classList.toggle("skryty", siete.data.length === 0);
  $("menuSietPopis").textContent = siete.data.length > 0
    ? (siete.data.length === 1 ? "1 uložená sieť"
      : siete.data.length < 5 ? `${siete.data.length} uložené siete` : `${siete.data.length} uložených sietí`)
    : "⚠️ zatiaľ žiadna";

  const m = moja.error ? null : moja.data;
  const akt = $("aktualnaSiet");
  if (!m || !m.ip) {
    akt.textContent = "Adresu tvojho pripojenia sa nepodarilo zistiť.";
  } else if (m.skolska) {
    akt.textContent = `✅ Teraz si pripojený cez školskú sieť „${m.skolska}“ (${m.ip}).`;
  } else {
    akt.textContent = `Teraz si pripojený cez adresu ${m.ip} – nie je uložená ako školská. ` +
      "Ak si práve v škole, pomenuj ju a klikni na tlačidlo.";
  }
  akt.classList.toggle("je-skolska", !!(m && m.skolska));
  pridatSietMozne = !!(m && m.ip && !m.skolska);
  $("pridatSiet").disabled = !pridatSietMozne;
}

$("pridatSiet").addEventListener("click", async (udalost) => {
  await sTlacidlom(udalost.currentTarget, async () => {
    const nazov = $("nazovSiete").value.trim();
    if (!nazov) {
      $("nazovSiete").focus();
      return ukazHlasku("Napíš názov siete, napr. „Budova A – učebňa“.", true);
    }
    const { data, error } = await db.rpc("pridaj_skolsku_siet", { p_nazov: nazov });
    if (error) return ukazHlasku(popisChyby(error), true);
    if (!data) return ukazHlasku("Sieť sa nepodarilo uložiť – adresu pripojenia sa nepodarilo zistiť.", true);
    $("nazovSiete").value = "";
    ukazHlasku(`Sieť „${nazov}“ je uložená ako školská.`);
    await nacitajSkolskeSiete();
  });
  $("pridatSiet").disabled = !pridatSietMozne; // sTlacidlom tlačidlo znova povolí
});

// Pri otvorení nastavenia zistíme aktuálne pripojenie znova (učiteľ mohol prejsť do inej budovy)
document.querySelector('.menu-nastaveni li[data-nastavenie="siet"]')
  .addEventListener("click", () => nacitajSkolskeSiete());
