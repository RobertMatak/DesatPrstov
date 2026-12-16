// ===== TOP 5 v triede: stupeň víťazov (faza19.sql → top5_ziaka) =====
// Otvorí sa z Rekordov (klik na lekciu alebo test v tabuľke „Tento rok“)
// a tlačidlom 🏆 TOP 5 pri rebríčku lekcie a testu.
// Lekcia: prepínač Rating / Rýchlosť / Presnosť, test: Rýchlosť / Presnosť.
// Ráta sa len tento školský rok; test = najlepší platný pokus zo všetkých testov roka.

const PORADIA_TOP5 = {
  rating: { nazov: "Rating", format: (h) => formatujBody(h) },             // lekcie.js
  rychlost: { nazov: "Rýchlosť", format: (h) => `${h} slov/min` },
  presnost: { nazov: "Presnosť", format: (h) => `${h} %` },
};
const MEDAILY = ["🥇", "🥈", "🥉"];

let top5 = null;           // údaje zo servera
let poradieTop5 = null;    // vybrané poradie (rating / rychlost / presnost)

async function ukazTop5(druh, lekcia) {
  podlaId("top5Nadpis").textContent = druh === "test"
    ? "🏆 TOP 5 · Test rýchlosti"
    : `🏆 TOP 5 · Lekcia ${lekcia}: ${LEKCIE[lekcia - 1].nazov}`; // lekcie-obsah.js
  podlaId("top5Podnadpis").textContent = "Načítavam…";
  podlaId("top5Prepinac").innerHTML = "";
  podlaId("top5Stupen").innerHTML = "";
  podlaId("top5Riadky").innerHTML = "";
  podlaId("vstup").blur();
  podlaId("oknoTop5").classList.remove("skryty");

  const { data, error } = await db.rpc("top5_ziaka", { p_kod: kodZiaka, p_druh: druh, p_lekcia: lekcia || null });
  if (error || !data) {
    podlaId("top5Podnadpis").textContent = "TOP 5 sa nepodarilo načítať. Skús to znova.";
    return;
  }
  top5 = data;
  podlaId("top5Podnadpis").textContent = `Trieda ${data.trieda} · školský rok ${data.rok}` +
    (druh === "test" ? " · najlepší platný pokus zo všetkých testov roka" : "");
  vykresliPrepinacTop5(druh === "test" ? ["rychlost", "presnost"] : ["rating", "rychlost", "presnost"]);
}

function vykresliPrepinacTop5(poradia) {
  const prepinac = podlaId("top5Prepinac");
  prepinac.innerHTML = "";
  for (const p of poradia) {
    const b = document.createElement("button");
    b.textContent = PORADIA_TOP5[p].nazov;
    b.dataset.poradie = p;
    b.addEventListener("click", () => vyberPoradieTop5(p));
    prepinac.appendChild(b);
  }
  vyberPoradieTop5(poradia[0]);
}

function vyberPoradieTop5(p) {
  poradieTop5 = p;
  for (const b of podlaId("top5Prepinac").children) b.classList.toggle("vybrany", b.dataset.poradie === p);
  vykresliTop5();
}

function vykresliTop5() {
  const por = top5.poradia[poradieTop5];
  const format = PORADIA_TOP5[poradieTop5].format;
  const stupen = podlaId("top5Stupen");
  const riadky = podlaId("top5Riadky");
  stupen.innerHTML = "";
  riadky.innerHTML = "";

  if (!por || por.pocet === 0) {
    stupen.classList.add("prazdny");
    stupen.textContent = "Tento rok tu ešte nikto z tvojej triedy nemá výsledok. Môžeš byť prvý!";
    return;
  }
  stupen.classList.remove("prazdny");

  // Stupeň: prvé tri pozície v poradí 2 – 1 – 3 (pri zhode môžu mať dvaja rovnaké miesto)
  const top = por.top;
  for (const i of [1, 0, 2]) {
    const t = top[i];
    const miesto = document.createElement("div");
    // Farba a výška stupňa podľa skutočného miesta (pri zhode dvaja strieborní)
    miesto.className = `miesto-stupna m${t ? Math.min(t.miesto, 3) : i + 1}` + (t && t.ja ? " ja" : "");
    if (t) {
      const medaila = document.createElement("div");
      medaila.className = "medaila";
      medaila.textContent = MEDAILY[Math.min(t.miesto, 3) - 1];
      const meno = document.createElement("div");
      meno.className = "meno";
      meno.textContent = t.meno + (t.ja ? " (TY)" : "");
      const hodnota = document.createElement("div");
      hodnota.className = "hodnota";
      hodnota.textContent = format(t.hodnota);
      miesto.append(medaila, prvokAvatara(t.avatar, t.meno, i === 0 ? 88 : 70), meno, hodnota); // avatary.js
    }
    const blok = document.createElement("div");
    blok.className = "blok";
    blok.textContent = t ? t.miesto : "";
    miesto.appendChild(blok);
    stupen.appendChild(miesto);
  }

  // 4. a 5. miesto (pri zhode aj viac)
  const riadok = (miesto, meno, avatar, hodnota, ja) => {
    const r = document.createElement("div");
    r.className = "riadok-top5" + (ja ? " ty" : "");
    const por = document.createElement("span");
    por.className = "poradie";
    por.textContent = miesto + ".";
    const m = document.createElement("span");
    m.className = "meno";
    m.append(prvokAvatara(avatar, meno, 34), meno);
    const h = document.createElement("span");
    h.className = "hodnota";
    h.textContent = hodnota;
    r.append(por, m, h);
    riadky.appendChild(r);
  };
  for (const t of top.slice(3)) riadok(t.miesto, t.meno + (t.ja ? " (TY)" : ""), t.avatar, format(t.hodnota), t.ja);

  // Žiak, ktorý nie je v TOP 5
  if (por.ja && !top.some((t) => t.ja)) {
    const oddel = document.createElement("div");
    oddel.className = "oddelovac";
    oddel.textContent = "• • •";
    riadky.appendChild(oddel);
    const chyba = por.piaty !== null ? por.piaty - por.ja.hodnota : null;
    // Fáza 25: rating presne (aj 0,001), ostatné ako doteraz
    const chybaText = chyba === null ? "" : poradieTop5 === "rating" ? formatujRozdiel(chyba) : format(Math.round(chyba * 10) / 10).replace(".", ",");
    const text = "TY" + (chyba !== null && chyba > 0 ? ` · do 5. miesta ti chýba ${chybaText}` : "");
    riadok(por.ja.miesto, text, mojAvatar, format(por.ja.hodnota), true); // avatar-ziak.js
  } else if (!por.ja) {
    const pozn = document.createElement("p");
    pozn.className = "navod";
    pozn.textContent = "Ty tu zatiaľ nemáš výsledok z tohto roka.";
    riadky.appendChild(pozn);
  }
}

function zavriTop5() {
  podlaId("oknoTop5").classList.add("skryty");
}

podlaId("top5Zavriet").addEventListener("click", zavriTop5);
podlaId("oknoTop5").addEventListener("click", (e) => { if (e.target === podlaId("oknoTop5")) zavriTop5(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !podlaId("oknoTop5").classList.contains("skryty")) zavriTop5();
});
podlaId("top5Lekcie").addEventListener("click", () => ukazTop5("lekcia", otvorenaLekcia)); // lekcie.js
podlaId("top5Testu").addEventListener("click", () => ukazTop5("test"));
