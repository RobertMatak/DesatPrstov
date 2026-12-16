// ===== Zvuky žiakov v Nastaveniach (učiteľ, fáza 26) =====
// Žiak si zvuky (ťuk pri chybe, gong na konci testu) zapína sám na stránke
// „Môj avatar“. Učiteľ ich tu môže vypnúť všetkým svojim žiakom naraz,
// napríklad keď v triede nemajú slúchadlá. Tabuľka nastavenia_ucitela (faza26.sql).

async function nacitajZvuky() {
  const { data, error } = await db.from("nastavenia_ucitela").select("zvuky_povolene");
  const bezTabulky = !!error; // nespustený faza26.sql
  $("chybaTabulkyZvukov").classList.toggle("skryty", !bezTabulky);
  $("povolitZvuky").disabled = bezTabulky;
  const povolene = !error && data.length > 0 ? data[0].zvuky_povolene !== false : true;
  $("povolitZvuky").checked = povolene;
  vypisStavZvukov(povolene);
}

function vypisStavZvukov(povolene) {
  $("menuZvukyPopis").textContent = povolene ? "žiaci si ich môžu zapnúť" : "vypnuté pre všetkých";
  $("stavZvukov").textContent = povolene
    ? "Žiaci si zvuky môžu zapnúť sami (predvolene ich majú vypnuté)."
    : "Zvuky sú vypnuté všetkým tvojim žiakom – tlačidlo zvukov im ukazuje „Zvuky vypol učiteľ“.";
}

$("povolitZvuky").addEventListener("change", async () => {
  const povolene = $("povolitZvuky").checked;
  $("povolitZvuky").disabled = true;
  const { error } = await db.from("nastavenia_ucitela")
    .upsert({ zvuky_povolene: povolene, zmenene: new Date().toISOString() });
  $("povolitZvuky").disabled = false;
  if (error) {
    $("povolitZvuky").checked = !povolene;
    $("stavZvukov").textContent = "Nepodarilo sa uložiť: " + error.message;
    return;
  }
  vypisStavZvukov(povolene);
});
