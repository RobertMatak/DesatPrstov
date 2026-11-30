// ===== Úrovne a zvieratká v Nastaveniach (učiteľ) =====
// Učiteľ si môže zmeniť pravidlá (presnosť, z koľkých výsledkov sa ráta priemer),
// a ku každému zvieratku názov, hranicu, povzbudivú vetu a vtipné vety po teste.
// Uloží sa to do tabuľky nastavenia_urovni (faza17.sql). Kým nič neuloží,
// platí predvolené z urovne.js. „Vrátiť predvolené“ riadok zmaže.

let nastavenieUrovniUcitela = zlucUrovne(null); // používa aj vysledky-admin.js (stĺpec Úroveň)

const MAX_VETA = 200;     // znakov v jednej vete
const MAX_VTIPNYCH = 20;  // viet pri jednom zvieratku

async function nacitajUrovne() {
  const { data, error } = await db.from("nastavenia_urovni").select("obsah");
  // Tabuľka ešte neexistuje (nespustený faza17.sql): platí predvolené a upravovať sa nedá
  const bezTabulky = !!error;
  $("chybaTabulkyUrovni").classList.toggle("skryty", !bezTabulky);
  $("ulozitUrovne").disabled = bezTabulky;
  $("predvoleneUrovne").disabled = bezTabulky;
  nastavenieUrovniUcitela = zlucUrovne(!error && data.length > 0 ? data[0].obsah : null);
  vykresliUrovne();
}

function vykresliUrovne() {
  const n = nastavenieUrovniUcitela;
  $("presnostUrovni").value = n.presnost;
  $("pocetUrovni").value = n.pocet;
  const telo = $("tabulkaUrovni");
  telo.innerHTML = "";
  n.urovne.forEach((u, i) => {
    const tr = document.createElement("tr");
    tr.dataset.zviera = u.zviera;

    const emoji = document.createElement("td");
    emoji.className = "emoji-urovne";
    emoji.textContent = u.emoji;

    const nazov = document.createElement("input");
    nazov.className = "nazov-urovne";
    nazov.maxLength = 30;
    nazov.value = u.nazov;

    const od = document.createElement("input");
    od.className = "od-urovne";
    od.type = "number";
    od.min = 0;
    od.max = 300;
    od.value = u.od;
    if (i === 0) {
      od.disabled = true; // prvá úroveň platí vždy od nuly
      od.title = "Prvá úroveň platí vždy od 0";
    }

    const veta = document.createElement("textarea");
    veta.className = "veta-urovne";
    veta.rows = 3;
    veta.maxLength = MAX_VETA;
    veta.value = u.veta;

    const vtipne = document.createElement("textarea");
    vtipne.className = "vtipne-urovne";
    vtipne.rows = 5;
    vtipne.value = u.vtipne.join("\n");

    for (const prvok of [emoji, nazov, od, veta, vtipne]) {
      if (prvok.tagName === "TD") tr.appendChild(prvok);
      else {
        const td = document.createElement("td");
        td.appendChild(prvok);
        tr.appendChild(td);
      }
    }
    telo.appendChild(tr);
  });
}

// Prečíta formulár a skontroluje ho. Vráti { obsah } alebo { chyba }.
function precitajUrovne() {
  const presnost = Number($("presnostUrovni").value);
  const pocet = Number($("pocetUrovni").value);
  if (!Number.isInteger(presnost) || presnost < 0 || presnost > 100) return { chyba: "Presnosť musí byť celé číslo od 0 do 100." };
  if (!Number.isInteger(pocet) || pocet < 1 || pocet > 20) return { chyba: "Počet výsledkov musí byť celé číslo od 1 do 20." };

  const urovne = [];
  let predchadzajuca = -1;
  for (const tr of $("tabulkaUrovni").children) {
    const emoji = tr.querySelector(".emoji-urovne").textContent;
    const nazov = tr.querySelector(".nazov-urovne").value.trim();
    const od = urovne.length === 0 ? 0 : Number(tr.querySelector(".od-urovne").value);
    const veta = tr.querySelector(".veta-urovne").value.trim();
    const vtipne = tr.querySelector(".vtipne-urovne").value.split("\n").map((x) => x.trim()).filter((x) => x);

    if (!nazov) return { chyba: `${emoji}: doplň názov.` };
    if (!Number.isInteger(od) || od < 0 || od > 300) return { chyba: `${emoji} ${nazov}: hranica musí byť celé číslo od 0 do 300.` };
    if (od <= predchadzajuca) return { chyba: `${emoji} ${nazov}: hranica musí byť vyššia ako pri predchádzajúcej úrovni (${predchadzajuca}).` };
    if (!veta) return { chyba: `${emoji} ${nazov}: doplň povzbudivú vetu.` };
    if (vtipne.length === 0) return { chyba: `${emoji} ${nazov}: napíš aspoň jednu vtipnú vetu.` };
    if (vtipne.length > MAX_VTIPNYCH) return { chyba: `${emoji} ${nazov}: najviac ${MAX_VTIPNYCH} vtipných viet.` };
    if (vtipne.some((x) => x.length > MAX_VETA)) return { chyba: `${emoji} ${nazov}: niektorá vtipná veta je dlhšia ako ${MAX_VETA} znakov.` };

    urovne.push({ zviera: tr.dataset.zviera, nazov, od, veta, vtipne });
    predchadzajuca = od;
  }
  return { obsah: { presnost, pocet, urovne } };
}

$("ulozitUrovne").addEventListener("click", () => {
  sTlacidlom($("ulozitUrovne"), async () => { // admin.js
    const { obsah, chyba } = precitajUrovne();
    if (chyba) return ukazHlasku(chyba, true);
    const { error } = await db.from("nastavenia_urovni").upsert({ obsah, zmenene: new Date().toISOString() });
    if (error) return ukazHlasku(popisChyby(error), true);
    nastavenieUrovniUcitela = zlucUrovne(obsah);
    ukazHlasku("Úrovne sú uložené. Žiaci ich uvidia pri ďalšom prihlásení alebo obnovení stránky.");
    if (vybranaTrieda) vykresliPrehlad(); // vysledky-admin.js: stĺpec Úroveň podľa nových hraníc
  });
});

$("predvoleneUrovne").addEventListener("click", () => {
  if (!confirm("Vrátiť všetky úrovne, hranice a vety na predvolené? Tvoje úpravy sa stratia.")) return;
  sTlacidlom($("predvoleneUrovne"), async () => {
    const { data } = await db.auth.getSession();
    const { error } = await db.from("nastavenia_urovni").delete().eq("ucitel_id", data.session.user.id);
    if (error) return ukazHlasku(popisChyby(error), true);
    nastavenieUrovniUcitela = zlucUrovne(null);
    vykresliUrovne();
    ukazHlasku("Úrovne sú vrátené na predvolené.");
    if (vybranaTrieda) vykresliPrehlad();
  });
});
