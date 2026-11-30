// ===== Úrovne a zvieratká (spoločné pre žiaka aj učiteľa) =====
// Úroveň žiaka = priemer jeho niekoľkých najlepších výsledkov (náhodné texty,
// knihy a test rýchlosti, bez lekcií) s presnosťou aspoň X %. Chýbajúce
// výsledky sa rátajú ako 0, takže na plnú rýchlosť treba napísať aspoň toľko textov.
// Podozrivé výsledky (⚠️, faza16.sql) sa nerátajú, kým ich učiteľ nepotvrdí.
// Úroveň písaním nikdy neklesne: lepší výsledok priemer zvýši, horší ho nezmení.
//
// Učiteľ si v Nastaveniach môže zmeniť pravidlá, názvy, hranice aj vety
// (tabuľka nastavenia_urovni, faza17.sql). Zvieratká a ich animácie sú pevné.

const PREDVOLENE_UROVNE = {
  presnost: 90, // % – výsledok s nižšou presnosťou sa do úrovne neráta
  pocet: 3,     // z koľkých najlepších výsledkov sa ráta priemer
  urovne: [
    {
      zviera: "slimak", nazov: "Slimáčik", od: 0,
      veta: "Každý začiatok je pomalý. Píš presne a rýchlosť príde sama!",
      vtipne: [
        "Ponáhľal som sa, ako sa len dalo!",
        "Pomaly, ale isto. Hlavne, že som nezablúdil.",
        "Môj domček je ťažký, preto mi to trvá.",
        "Nabudúce si zoberiem turbo sliz!",
      ],
    },
    {
      zviera: "korytnacka", nazov: "Korytnačka", od: 10,
      veta: "Pomaly, ale isto! Prsty si už zvykajú na klávesnicu.",
      vtipne: [
        "Raz som predbehla zajaca. Raz.",
        "Ja sa nikam neponáhľam, mám sto rokov času.",
        "Krok za krokom, písmenko za písmenkom.",
        "Pancier mám pevný a prsty čoskoro tiež!",
      ],
    },
    {
      zviera: "jezko", nazov: "Ježko", od: 15,
      veta: "Už to ide! Drž prsty na základnom rade a píš ďalej.",
      vtipne: [
        "Pichľavo dobrý výkon!",
        "Klbko sa kotúľa ďalej!",
        "Fuj-fuj-fuj, ešte kúsok a budem zajko!",
        "Prsty mi behajú ako ihličky!",
      ],
    },
    {
      zviera: "zajko", nazov: "Zajko", od: 20,
      veta: "Hop! Si rýchlejší a rýchlejší. Len tak ďalej!",
      vtipne: [
        "Hop, hop, hop a ďalšie slovo!",
        "Mrkvičku na posilnenie a ide sa ďalej!",
        "Uši mám dlhé, ale prsty rýchle!",
        "Zajačí skok rovno do rebríčka!",
      ],
    },
    {
      zviera: "vevericka", nazov: "Veverička", od: 25,
      veta: "Šikovné prsty skáču po klávesnici ako veverička po stromoch!",
      vtipne: [
        "Orieškov plné líčka, slov plná obrazovka!",
        "Skáčem z vety na vetu ako z konára na konár!",
        "Chvost hore, prsty v pohotovosti!",
        "Ešte jeden oriešok a dobehnem líšku!",
      ],
    },
    {
      zviera: "liska", nazov: "Líška", od: 30,
      veta: "Prefíkane rýchle prsty! Teraz to chce vytrvať.",
      vtipne: [
        "Šikovná ako líška, rýchla ako blesk!",
        "Prefíkane rýchle prsty!",
        "Na klávesnici som ako doma v nore.",
        "Ryšavý chvost a ryšavá rýchlosť!",
      ],
    },
    {
      zviera: "jelen", nazov: "Jeleň", od: 35,
      veta: "Ladne a rýchlo! Píšeš už ako skúsený pisár.",
      vtipne: [
        "Parohy hore, prsty vpred!",
        "Cez slová preskakujem ako cez potoky!",
        "Les sa trasie, keď píšem!",
        "Elegantne a rýchlo, tak to robím ja.",
      ],
    },
    {
      zviera: "kon", nazov: "Kôň", od: 40,
      veta: "Cválaš po klávesnici! To je už poriadna rýchlosť.",
      vtipne: [
        "Ihaha! To bol cval!",
        "Klapot kopýt, klapot klávesov!",
        "Podkovy mi až iskria!",
        "Kto ma dobehne? Nikto!",
      ],
    },
    {
      zviera: "gepard", nazov: "Gepard", od: 50,
      veta: "Neuveriteľné! Patríš medzi najrýchlejších pisárov v škole.",
      vtipne: [
        "Videl to niekto? Lebo ja nie!",
        "Klávesnica sa ešte stále dymí!",
        "Fíí! Prepáčte, to boli moje prsty.",
        "Som taký rýchly, že som tu bol už včera.",
      ],
    },
    {
      zviera: "sokol", nazov: "Sokol", od: 60,
      veta: "Najvyššia úroveň! Si skutočný majster desiatich prstov.",
      vtipne: [
        "Z výšky vidím celý rebríček. Som navrchu!",
        "Letím rýchlosťou blesku!",
        "Písmenká sa ani nestihli zľaknúť!",
        "Tvoje slová doručila sokolia pošta!",
      ],
    },
  ],
};

// Obrázok každého zvieraťa (pevný, podľa neho sa vyberá aj animácia)
const EMOJI_ZVIERAT = {
  slimak: "🐌", korytnacka: "🐢", jezko: "🦔", zajko: "🐰", vevericka: "🐿️",
  liska: "🦊", jelen: "🦌", kon: "🐎", gepard: "🐆", sokol: "🦅",
};

// Druhy výsledkov, ktoré sa rátajú do úrovne (lekcie nie: krátke cvičenia sú príliš ľahké)
const DRUHY_DO_UROVNE = ["nahodne", "kniha", "test"];

// Spojí nastavenie učiteľa s predvoleným: čo učiteľ nezmenil alebo je neplatné, ostane predvolené
function zlucUrovne(odUcitela) {
  const u = odUcitela && typeof odUcitela === "object" ? odUcitela : {};
  const cislo = (x, min, max, predvolene) =>
    Number.isInteger(x) && x >= min && x <= max ? x : predvolene;
  const vlastne = Array.isArray(u.urovne) ? u.urovne : [];
  const urovne = PREDVOLENE_UROVNE.urovne.map((p, i) => {
    const v = vlastne.find((x) => x && x.zviera === p.zviera) || {};
    const text = (x, predvolene) => (typeof x === "string" && x.trim() ? x.trim() : predvolene);
    const vtipne = Array.isArray(v.vtipne) ? v.vtipne.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()) : [];
    return {
      zviera: p.zviera,
      emoji: EMOJI_ZVIERAT[p.zviera],
      nazov: text(v.nazov, p.nazov),
      od: i === 0 ? 0 : cislo(v.od, 1, 300, p.od),
      veta: text(v.veta, p.veta),
      vtipne: vtipne.length > 0 ? vtipne : p.vtipne,
    };
  });
  // Hranice musia stúpať; keby nie (pokazené nastavenie), použijeme predvolené
  const stupaju = urovne.every((x, i) => i === 0 || x.od > urovne[i - 1].od);
  if (!stupaju) urovne.forEach((x, i) => (x.od = PREDVOLENE_UROVNE.urovne[i].od));
  return {
    presnost: cislo(u.presnost, 0, 100, PREDVOLENE_UROVNE.presnost),
    pocet: cislo(u.pocet, 1, 20, PREDVOLENE_UROVNE.pocet),
    urovne,
  };
}

// Rýchlosť pre úroveň: priemer `pocet` najlepších výsledkov (chýbajúce = 0), na 1 desatinné miesto
function rychlostUrovne(vysledky, nast) {
  const najlepsie = vysledky
    .filter((v) => DRUHY_DO_UROVNE.includes(v.druh || "nahodne") && (v.stav || "ok") === "ok" &&
                   typeof v.rychlost === "number" && v.presnost >= nast.presnost)
    .map((v) => v.rychlost)
    .sort((a, b) => b - a)
    .slice(0, nast.pocet);
  const sucet = najlepsie.reduce((s, r) => s + r, 0);
  return { rychlost: Math.round((sucet / nast.pocet) * 10) / 10, pocet: najlepsie.length };
}

// Index úrovne pre danú rýchlosť (najvyššia úroveň, ktorej hranicu rýchlosť dosiahla)
function indexUrovne(rychlost, nast) {
  let index = 0;
  nast.urovne.forEach((u, i) => { if (rychlost >= u.od) index = i; });
  return index;
}

// Všetko o úrovni žiaka: { index, uroven, dalsia, rychlost, pocet, chyba }
function urovenZiaka(vysledky, nast) {
  const { rychlost, pocet } = rychlostUrovne(vysledky, nast);
  const index = indexUrovne(rychlost, nast);
  const dalsia = nast.urovne[index + 1] || null;
  return {
    index, rychlost, pocet,
    uroven: nast.urovne[index],
    dalsia,
    chyba: dalsia ? Math.round((dalsia.od - rychlost) * 10) / 10 : 0, // koľko slov/min chýba do ďalšej
  };
}

// "3,5" namiesto "3.5"
const desatinne = (x) => String(x).replace(".", ",");

// Scéna s animovaným zvieratkom (CSS animácia podľa zvieraťa, style.css)
function vytvorScenu(zviera) {
  const scena = document.createElement("div");
  scena.className = "scena";
  const pohyb = document.createElement("div");
  pohyb.className = "pohyb pohyb-" + zviera;
  const telo = document.createElement("span");
  telo.className = "telo telo-" + zviera;
  telo.textContent = EMOJI_ZVIERAT[zviera];
  pohyb.appendChild(telo);
  scena.appendChild(pohyb);
  return scena;
}

const nahodnaVeta = (uroven) => uroven.vtipne[Math.floor(Math.random() * uroven.vtipne.length)];
