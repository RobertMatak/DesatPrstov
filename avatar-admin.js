// ===== Avatar žiaka u učiteľa (Žiaci a kódy → Avatar) =====
// Učiteľ môže žiakovi avatar zmeniť (na voľný alebo taký, ktorý má žiak
// odomknutý) alebo zrušiť – napríklad keď sa niekto vysmieva.
// Zamknuté avatary dať nemôže, aby ostali spravodlivé.

let ziakAvatara = null; // žiak, ktorému práve meníme avatar

async function otvorAvatarUcitel(ziak) {
  ziakAvatara = ziak;
  const { data, error } = await db.from("odomknute_avatary").select("avatar").eq("ziak_id", ziak.id);
  if (error) return ukazHlasku("Avatary sa nepodarilo načítať. Je spustený faza18.sql?", true);
  const odomknute = data.map((r) => r.avatar);
  $("nadpisOknaAvatara").textContent = `Avatar: ${ziak.meno}`;
  $("zrusitAvatar").disabled = !ziak.avatar;

  const obal = $("mriezkaAvatarovUcitel");
  obal.innerHTML = "";
  for (const sekcia of katalogAvatarov(nastavenieUrovniUcitela)) { // avatary.js, urovne-admin.js
    const nadpis = document.createElement("h3");
    nadpis.textContent = sekcia.nadpis;
    const mriezka = document.createElement("div");
    mriezka.className = "mriezka-avatarov";
    for (const p of sekcia.polozky) {
      const mozno = p.za === null || odomknute.includes(p.id);
      const karta = document.createElement("button");
      karta.className = "karta-avatara" + (mozno ? "" : " zamknuty") + (p.id === ziak.avatar ? " vybrany" : "");
      karta.disabled = !mozno;
      karta.title = mozno ? p.nazov || "Vybrať" : `Zamknuté: ${p.za}`;
      karta.appendChild(prvokAvatara(p.id, ziak.meno, 48));
      if (p.nazov) {
        const n = document.createElement("div");
        n.className = "nazov-avatara";
        n.textContent = p.nazov;
        karta.appendChild(n);
      }
      if (mozno) karta.addEventListener("click", () => nastavAvatarUcitel(p.id));
      mriezka.appendChild(karta);
    }
    obal.append(nadpis, mriezka);
  }
  $("oknoAvatara").classList.remove("skryty");
}

async function nastavAvatarUcitel(avatar) {
  const ziak = ziakAvatara;
  const { error } = await db.from("ziaci").update({ avatar }).eq("id", ziak.id);
  if (error) return ukazHlasku(popisChyby(error), true);
  zavriOknoAvatara();
  ukazHlasku(avatar ? `Avatar žiaka ${ziak.meno} je zmenený.` : `Avatar žiaka ${ziak.meno} je zrušený.`);
  await nacitajZiakov();                      // admin.js
  if (vybranaTrieda) vykresliPrehlad();       // vysledky-admin.js: avatar pri mene
}

function zavriOknoAvatara() {
  $("oknoAvatara").classList.add("skryty");
  ziakAvatara = null;
}

$("zrusitAvatar").addEventListener("click", () => {
  if (!ziakAvatara) return;
  if (!confirm(`Zrušiť avatar žiaka ${ziakAvatara.meno}? Bude mať krúžok s prvým písmenom mena.`)) return;
  nastavAvatarUcitel(null);
});
$("zavrietOknoAvatara").addEventListener("click", zavriOknoAvatara);
$("oknoAvatara").addEventListener("click", (e) => { if (e.target === $("oknoAvatara")) zavriOknoAvatara(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ziakAvatara) zavriOknoAvatara(); });
