// ===== Záloha (⚙️ Nastavenia → Záloha) =====
// Stiahne všetky dáta učiteľa do súboru JSON v jeho počítači:
// triedy, žiakov (aj s kódmi), výsledky, texty, knihy, testy, rekordy, nastavenia…
// Učiteľ vidí len svoje údaje (pravidlá v databáze), takže záloha obsahuje len ich.
// Bezplatný Supabase nerobí automatické zálohy, preto je dobré stiahnuť ju raz za mesiac.
// Súbor sa dá neskôr načítať naspäť (obnova zo zálohy zatiaľ nie je naprogramovaná).

const KLUC_POSLEDNA_ZALOHA = "desatPrstov.poslednaZaloha";
const VERZIA_ZALOHY = 1;

// Tabuľky v zálohe a podľa čoho ich zoradiť (kvôli načítaniu po častiach)
const TABULKY_ZALOHY = [
  ["triedy", ["id"]],
  ["ziaci", ["id"]],
  ["vysledky", ["id"]],
  ["statistika_klavesov", ["ziak_id", "znak"]],
  ["texty", ["id"]],
  ["knihy", ["id"]],
  ["kapitoly", ["id"]],
  ["postup_kapitol", ["ziak_id", "kapitola_id"]],
  ["dlzky_rocnikov", ["rocnik"]],
  ["testy_rychlosti", ["id"]],
  ["rekordy_lekcii", ["id"]],
  ["rekordy_testu", ["id"]],
  ["nastenka_ucitela", ["ucitel_id"]],
  ["nastavenia_urovni", ["ucitel_id"]],
  ["odomknute_avatary", ["ziak_id", "avatar"]],
  ["prihlasenia", ["id"]],     // fáza 23
  ["skolske_siete", ["id"]],   // fáza 23
  ["nastavenia_ucitela", ["ucitel_id"]], // fáza 26
];

// Celá tabuľka po 1000 riadkoch (nacitajVsetko je z vysledky-admin.js)
async function nacitajTabulku(nazov, poradie) {
  const dotaz = (zoradit) => () => {
    let q = db.from(nazov).select("*");
    if (zoradit) for (const stlpec of poradie) q = q.order(stlpec);
    return q;
  };
  try {
    return await nacitajVsetko(dotaz(true));
  } catch (chyba) {
    // Tabuľka bez daného stĺpca: skúsime bez zoradenia
    if (chyba.code === "42703") return await nacitajVsetko(dotaz(false));
    throw chyba;
  }
}

function nazovSuboruZalohy(datum) {
  const dva = (n) => String(n).padStart(2, "0");
  return `desat-prstov-zaloha-${datum.getFullYear()}-${dva(datum.getMonth() + 1)}-${dva(datum.getDate())}` +
    `-${dva(datum.getHours())}${dva(datum.getMinutes())}.json`;
}

function stiahniSubor(nazov, text) {
  const odkaz = document.createElement("a");
  odkaz.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  odkaz.download = nazov;
  document.body.appendChild(odkaz);
  odkaz.click();
  odkaz.remove();
  setTimeout(() => URL.revokeObjectURL(odkaz.href), 10000);
}

// Kam uložiť: v Chrome a Edge okno „Uložiť ako“ (vyberie sa priečinok aj názov).
// Musí sa otvoriť hneď po kliknutí, preto ešte pred sťahovaním dát.
// Vráti súbor, null = stiahnuť klasicky (iný prehliadač), "zrusene" = učiteľ okno zavrel.
async function vyberKamUlozit(nazov) {
  if (typeof window.showSaveFilePicker !== "function") return null;
  try {
    return await window.showSaveFilePicker({
      suggestedName: nazov,
      types: [{ description: "Záloha Desať Prstov", accept: { "application/json": [".json"] } }],
    });
  } catch (chyba) {
    if (chyba.name === "AbortError") return "zrusene";
    return null; // okno sa nedá otvoriť (napr. zakázané): stiahneme klasicky
  }
}

async function vytvorZalohu() {
  const stav = $("stavZalohy");
  const teraz = new Date();
  const subor = await vyberKamUlozit(nazovSuboruZalohy(teraz));
  if (subor === "zrusene") {
    stav.textContent = "Záloha zrušená.";
    return;
  }
  const { data: sedenie } = await db.auth.getSession();
  const zaloha = {
    aplikacia: "Desať Prstov",
    verzia: VERZIA_ZALOHY,
    vytvorene: teraz.toISOString(),
    ucitel: sedenie.session ? sedenie.session.user.email : null,
    tabulky: {},
    chyby: {}, // tabuľky, ktoré sa nepodarilo stiahnuť (napr. ešte nespustený SQL súbor)
  };

  for (const [nazov, poradie] of TABULKY_ZALOHY) {
    stav.textContent = `Sťahujem: ${nazov}…`;
    try {
      zaloha.tabulky[nazov] = await nacitajTabulku(nazov, poradie);
    } catch (chyba) {
      zaloha.chyby[nazov] = chyba.message || String(chyba);
    }
  }

  const text = JSON.stringify(zaloha, null, 1);
  if (subor) {
    stav.textContent = "Ukladám…";
    const zapis = await subor.createWritable();
    await zapis.write(text);
    await zapis.close();
  } else {
    stiahniSubor(nazovSuboruZalohy(teraz), text);
  }
  try { localStorage.setItem(KLUC_POSLEDNA_ZALOHA, teraz.toISOString()); } catch (chyba) {}

  const pocet = (t) => (zaloha.tabulky[t] || []).length.toLocaleString("sk-SK");
  stav.textContent = `Hotovo: ${pocet("triedy")} tried, ${pocet("ziaci")} žiakov, ${pocet("vysledky")} výsledkov. ` +
    (subor ? `Uložené do súboru ${subor.name}.` : "Súbor nájdeš v priečinku Stiahnuté súbory.") +
    (Object.keys(zaloha.chyby).length ? ` Nestiahli sa: ${Object.keys(zaloha.chyby).join(", ")}.` : "");
  ukazPoslednuZalohu();
}

// Kedy bola posledná záloha z tohto prehliadača (aj v menu Nastavení)
function ukazPoslednuZalohu() {
  let posledna = null;
  try { posledna = localStorage.getItem(KLUC_POSLEDNA_ZALOHA); } catch (chyba) {}
  const popis = $("menuZalohaPopis");
  if (!posledna) {
    $("poslednaZaloha").textContent = "Z tohto prehliadača si zálohu ešte nestiahol.";
    popis.textContent = "zatiaľ žiadna";
    return;
  }
  const datum = new Date(posledna);
  const dni = Math.floor((Date.now() - datum.getTime()) / 86400000);
  $("poslednaZaloha").textContent = `Posledná záloha z tohto prehliadača: ${datum.toLocaleString("sk-SK")}` +
    (dni >= 30 ? ` (pred ${dni} dňami – je čas na novú)` : "");
  popis.textContent = dni >= 30 ? `pred ${dni} dňami ⚠️` : `naposledy ${datum.toLocaleDateString("sk-SK")}`;
}

$("stiahnutZalohu").addEventListener("click", () => sTlacidlom($("stiahnutZalohu"), vytvorZalohu)); // admin.js
ukazPoslednuZalohu();
