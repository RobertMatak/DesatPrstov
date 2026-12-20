// ===== Celá trieda: Test rýchlosti dnes (fáza 28) =====
// Pod tabuľkou lekcií: kto dnes robil test rýchlosti, koľko pokusov, najlepší výsledok
// a 🎉 pri tom, kto prekonal svoje maximum tohto školského roka.
// Údaje berie z vysledkyTriedy (vysledky-admin.js), takže sa obnovujú naživo.

const MIN_PRESNOST_TESTU_ADMIN = 80; // rovnako ako min_presnost_testu() v databáze

const denVyslednku = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

function zaciatokSkolskehoRoka(teraz = new Date()) {
  return new Date(teraz.getFullYear() - (teraz.getMonth() < 8 ? 1 : 0), 8, 1);
}

function vykresliTestyDnes() {
  const kontajner = $("testyDnesKontajner");
  const obal = $("testyDnes");
  obal.innerHTML = "";
  // Len pre celú triedu (pri vybranom žiakovi sú jeho testy v zozname výsledkov)
  kontajner.classList.toggle("skryty", !!vybranyZiak || ziaci.length === 0);
  if (vybranyZiak || ziaci.length === 0) return;

  const dnes = denVyslednku(new Date().toISOString());
  const odRoka = zaciatokSkolskehoRoka();
  const testy = vysledkyTriedy.filter((v) => v.druh === "test"); // bez odmietnutých
  const zapocitany = (v) => (v.stav || "ok") === "ok" && v.presnost >= MIN_PRESNOST_TESTU_ADMIN;

  const tabulka = document.createElement("table");
  tabulka.className = "lekcie-triedy testy-dnes";
  const hlavicka = document.createElement("tr");
  for (const nazov of ["Žiak", "Pokusov dnes", "Najlepší dnes", "Presnosť", "Započítaný", "Naposledy", ""]) {
    hlavicka.appendChild(bunkaTabulky("th", nazov)); // lekcie-admin.js
  }
  tabulka.appendChild(hlavicka);

  let robilo = 0;
  for (const ziak of ziaci) {
    const jeho = testy.filter((v) => v.ziak_id === ziak.id);
    const dnesne = jeho.filter((v) => denVyslednku(v.datum) === dnes);
    const tr = document.createElement("tr");
    if (!ziak.aktivny) tr.classList.add("vypnuty");
    tr.appendChild(bunkaTabulky("td", ziak.meno));

    if (dnesne.length === 0) {
      for (let i = 0; i < 6; i++) {
        const td = bunkaTabulky("td", i === 0 ? "–" : "");
        td.className = "sivy";
        tr.appendChild(td);
      }
    } else {
      robilo++;
      // Najlepší dnes: najprv započítané (rýchlosť), inak najlepšia rýchlosť z ostatných
      const zoradene = [...dnesne].sort((a, b) =>
        (zapocitany(b) - zapocitany(a)) || (b.rychlost - a.rychlost) || (b.presnost - a.presnost));
      const najlepsi = zoradene[0];
      const posledny = dnesne[dnesne.length - 1];
      const maxPred = Math.max(-1, ...jeho.filter((v) =>
        zapocitany(v) && new Date(v.datum) >= odRoka && denVyslednku(v.datum) !== dnes).map((v) => v.rychlost));
      const novyMax = zapocitany(najlepsi) && najlepsi.rychlost > maxPred;

      tr.append(
        bunkaTabulky("td", String(dnesne.length)),
        bunkaTabulky("td", `${najlepsi.rychlost} slov/min`),
        bunkaTabulky("td", `${najlepsi.presnost} %`),
        bunkaTabulky("td", dnesne.some(zapocitany) ? "✓" : "✗"),
        bunkaTabulky("td", new Date(posledny.datum).toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" })),
      );
      const max = bunkaTabulky("td", "");
      if (novyMax) {
        max.textContent = maxPred < 0 ? "🎉 prvý tento rok" : `🎉 nové maximum (+${najlepsi.rychlost - maxPred})`;
        max.className = "nove-maximum";
      }
      tr.appendChild(max);
      if (!dnesne.some(zapocitany)) tr.children[4].className = "zaseknuty";
    }
    tr.classList.add("klikatelny");
    tr.addEventListener("click", () => {
      vybranyZiak = ziak;          // vysledky-admin.js
      zapamataj("ziak", ziak.id);  // admin.js
      vykresliPrehlad();
      vykresliAnalyzu();
    });
    tabulka.appendChild(tr);
  }

  const suhrn = document.createElement("tr");
  suhrn.className = "suhrn";
  suhrn.append(bunkaTabulky("td", "Spolu"), bunkaTabulky("td", `test robilo ${robilo} z ${ziaci.length}`));
  suhrn.children[1].colSpan = 6;
  tabulka.appendChild(suhrn);
  obal.appendChild(tabulka);
}
