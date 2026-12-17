// ===== Avatar žiaka v aplikácii (katalóg a kreslenie je v avatary.js) =====
// - avatar v menu a na Domove, obrazovka s výberom avatara
// - po každom výsledku sa databázy spýtame, či žiak niečo neodomkol (faza18.sql);
//   nové avatary ukážeme v okne „🎁 Nový avatar!“
// Čo je odomknuté, rozhoduje databáza: zamknutý avatar si žiak nevyberie ani cez konzolu.

let mojAvatar = null;          // napr. "e:🐶", "z:liska", "p:drak" alebo null (krúžok s písmenom)
let odomknuteAvatary = null;   // zoznam id zo servera (null = ešte nenačítané)
let podrobnostiAvatarov = {};  // fáza 24: { id: { datum, detail } } – kedy a za čo presne
const KLUC_ZNAME_AVATARY = "desatPrstov.zname_avatary"; // { ziak, zoznam } – čo už žiak videl (kvôli oknu)

const menoPrihlaseneho = () => podlaId("menoZiaka").textContent.trim(); // kniznica.js
const jeVolny = (id) => VOLNE_EMOJI.some((e) => "e:" + e === id); // avatary.js
const jeOdomknuty = (id) => jeVolny(id) || (odomknuteAvatary || []).includes(id);

// Malý avatar v menu (klikom sa otvorí výber)
function aktualizujAvatarMenu() {
  const miesto = podlaId("avatarMenu");
  miesto.innerHTML = "";
  miesto.appendChild(prvokAvatara(mojAvatar, menoPrihlaseneho(), 44));
}

// Na Domove: veľký avatar a tlačidlo (volá domov.js)
function vykresliAvatarDomov() {
  const miesto = podlaId("avatarDomov");
  miesto.innerHTML = "";
  miesto.appendChild(prvokAvatara(mojAvatar, menoPrihlaseneho(), 72));
  podlaId("zmenitAvatar").textContent = mojAvatar ? "🎭 Zmeniť avatar" : "🎭 Vyber si avatar";
}

// ----- Zoznam odomknutých zo servera + okno s novými -----
function nacitajZname() {
  try {
    const z = JSON.parse(localStorage.getItem(KLUC_ZNAME_AVATARY));
    return z && z.ziak === znackaZiaka ? z.zoznam : null; // ziak.js
  } catch (chyba) {
    return null;
  }
}

function ulozZname(zoznam) {
  try {
    localStorage.setItem(KLUC_ZNAME_AVATARY, JSON.stringify({ ziak: znackaZiaka, zoznam }));
  } catch (chyba) {}
}

// Po prihlásení (ukazNove = false: doterajšie nové neoslavujeme) a po každom výsledku (true)
async function nacitajAvatary(ukazNove) {
  const { data, error } = await db.rpc("moje_avatary", { p_kod: kodZiaka });
  if (error || !data) return;
  odomknuteAvatary = data.odomknute;
  podrobnostiAvatarov = data.podrobnosti || {}; // faza24.sql (staršia databáza ich nemá)
  mojAvatar = data.avatar;
  aktualizujAvatarMenu();

  const zname = nacitajZname();
  ulozZname(odomknuteAvatary);
  if (!ukazNove || zname === null) return;
  const nove = odomknuteAvatary.filter((id) => !zname.includes(id));
  if (nove.length === 0) return;

  // Okno s novými avatarmi (uroven-ziak.js)
  const katalog = katalogAvatarov(nastavenieUrovni).flatMap((s) => s.polozky);
  const mriezka = document.createElement("div");
  mriezka.className = "nove-avatary";
  for (const id of nove) {
    const p = katalog.find((x) => x.id === id);
    const karta = document.createElement("div");
    karta.className = "novy-avatar";
    const meno = document.createElement("div");
    meno.textContent = p ? p.nazov || "" : "";
    karta.append(prvokAvatara(id, "", 72), meno);
    mriezka.appendChild(karta);
  }
  ukazOkno({
    nadpis: nove.length === 1 ? "🎁 Nový avatar!" : `🎁 ${nove.length} nové avatary!`,
    prvky: mriezka,
    text: `Vybrať si ${nove.length === 1 ? "ho" : "ich"} môžeš na Domove tlačidlom 🎭 Zmeniť avatar.`,
  });
}

// Volá vysledky.js, keď sa výsledok uložil
function poUlozeniVysledku() {
  nacitajAvatary(true);
}

// ===== Obrazovka výberu avatara =====
async function ukazVyberAvatara() {
  aktualnaKapitola = null; // kniznica.js
  aktualneCvicenie = null; // lekcie.js
  aktualnyTest = null;     // test.js
  ukazObrazovku("avatar");
  vykresliVyberAvatara();
  await nacitajAvatary(false); // čerstvý zoznam (databáza pritom odomkne, čo si žiak zaslúžil)
  vykresliVyberAvatara();
}

function vykresliVyberAvatara() {
  const obal = podlaId("vyberAvatara");
  obal.innerHTML = "";
  const katalog = katalogAvatarov(nastavenieUrovni);
  const spolu = katalog.reduce((s, k) => s + k.polozky.length, 0);
  const mam = katalog.reduce((s, k) => s + k.polozky.filter((p) => jeOdomknuty(p.id)).length, 0);
  podlaId("popisAvatara").textContent = odomknuteAvatary === null
    ? "Načítavam…"
    : `Máš ${mam} z ${spolu} avatarov. Zamknuté 🔒 získaš za úspechy – pri každom je napísané za čo (okrem tajných ❓).`;

  // Fáza 24: ako sa ráta úroveň a koľko chýba do ďalšej
  stavUrovne = urovenZiaka(nacitajVysledky(), nastavenieUrovni); // urovne.js, vysledky.js
  const n = nastavenieUrovni;
  podlaId("urovenAvatara").textContent =
    `Úroveň = priemer tvojich ${n.pocet} najlepších výsledkov (náhodné texty, knihy a testy) s presnosťou aspoň ${n.presnost} %. ` +
    `Teraz máš ${desatinne(Math.round(stavUrovne.rychlost * 10) / 10)} slov/min` +
    (stavUrovne.dalsia
      ? `, do úrovne ${stavUrovne.dalsia.emoji} ${stavUrovne.dalsia.nazov} ti chýba ${desatinne(stavUrovne.chyba)}.`
      : " – máš najvyššiu úroveň! 🎉");

  // Bez avatara (krúžok s písmenom)
  const bez = vytvorKartuAvatara({ id: null, nazov: "Bez avatara", za: null }, true);
  obal.appendChild(bez);

  for (const sekcia of katalog) {
    const nadpis = document.createElement("h2");
    nadpis.textContent = sekcia.nadpis;
    const popis = document.createElement("p");
    popis.className = "navod";
    popis.textContent = sekcia.popis;
    const mriezka = document.createElement("div");
    mriezka.className = "mriezka-avatarov";
    for (const p of sekcia.polozky) mriezka.appendChild(vytvorKartuAvatara(p, jeOdomknuty(p.id)));
    obal.append(nadpis, popis, mriezka);
  }
}

let stavUrovne = null; // urovenZiaka(): rýchlosť žiaka a koľko chýba (fáza 24)

// „3. 12.“ z dátumu
const kratkyDatum = (iso) => new Date(iso).toLocaleDateString("sk-SK", { day: "numeric", month: "numeric" });

function vytvorKartuAvatara(p, odomknuty) {
  // Fáza 27: tajný avatar, ktorý žiak ešte nemá – len otáznik, bez mena a bez „za čo“
  if (p.tajny && !odomknuty) {
    const karta = document.createElement("button");
    karta.className = "karta-avatara zamknuty tajny";
    karta.disabled = true;
    karta.title = "Tajný avatar";
    const otaznik = document.createElement("div");
    otaznik.className = "avatar-tajny";
    otaznik.textContent = "❓";
    const n = document.createElement("div");
    n.className = "nazov-avatara";
    n.textContent = "???";
    karta.append(otaznik, n);
    return karta;
  }
  const karta = document.createElement("button");
  karta.className = "karta-avatara" + (odomknuty ? "" : " zamknuty") + (p.id === mojAvatar ? " vybrany" : "");
  karta.disabled = !odomknuty;
  karta.title = odomknuty ? (p.nazov || "Vybrať") : `Zamknuté: ${p.za}`;
  karta.appendChild(prvokAvatara(p.id, menoPrihlaseneho(), 64));
  if (p.nazov) {
    const n = document.createElement("div");
    n.className = "nazov-avatara";
    n.textContent = p.nazov;
    karta.appendChild(n);
  }
  if (!odomknuty && p.za) {
    const za = document.createElement("div");
    za.className = "za-avatara";
    za.textContent = "🔒 " + p.za;
    karta.appendChild(za);
    // Pri avatare za úroveň: koľko ešte chýba
    if (p.od !== undefined && stavUrovne && p.od > stavUrovne.rychlost) {
      const chyba = document.createElement("div");
      chyba.className = "chyba-avatara";
      chyba.textContent = `chýba ti ${desatinne(Math.round((p.od - stavUrovne.rychlost) * 10) / 10)}`;
      karta.appendChild(chyba);
    }
  } else if (odomknuty && p.za && p.id) {
    // Fáza 24: aj pri odomknutom je vidieť, za čo ho žiak získal (a kedy)
    const po = podrobnostiAvatarov[p.id] || {};
    const za = document.createElement("div");
    za.className = "za-avatara ziskany";
    za.textContent = "✓ " + p.za + (po.detail ? ` – ${po.detail}` : "") + (po.datum ? `, ${kratkyDatum(po.datum)}` : "");
    karta.appendChild(za);
  }
  if (odomknuty) karta.addEventListener("click", () => vyberAvatar(p.id));
  return karta;
}

async function vyberAvatar(id) {
  const { data, error } = await db.rpc("nastav_avatar", { p_kod: kodZiaka, p_avatar: id });
  if (error || !data) {
    podlaId("popisAvatara").textContent = "Avatar sa nepodarilo uložiť. Skús to znova.";
    return;
  }
  mojAvatar = id;
  aktualizujAvatarMenu();
  vykresliVyberAvatara();
}

podlaId("zmenitAvatar").addEventListener("click", ukazVyberAvatara);
podlaId("avatarDomov").addEventListener("click", ukazVyberAvatara);
podlaId("avatarMenu").addEventListener("click", ukazVyberAvatara);
podlaId("spatZAvatara").addEventListener("click", () => ukazDomov()); // domov.js
