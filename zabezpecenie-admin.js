// ===== Desať Prstov – dvojstupňové overenie učiteľa (fáza 22) =====
// Pri prihlásení okrem hesla aj 6-miestny kód z aplikácie v mobile (TOTP).
// Používa vstavanú podporu v Supabase (db.auth.mfa). Databáza to stráži aj sama:
// keď má učiteľ overenie zapnuté, bez kódu z mobilu jej pravidlá nevydajú žiadne
// údaje (supabase/faza22.sql), takže sa to nedá obísť ani mimo tejto stránky.

let novyFaktor2fa = null; // práve zapínané overenie (čaká na prvý kód)

// Je učiteľ prihlásený heslom, ale ešte nezadal kód z mobilu?
async function potrebujeKodZMobilu() {
  const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

// Overené (zapnuté) overenie kódom, alebo null
async function zapnuteOverenie() {
  const { data, error } = await db.auth.mfa.listFactors();
  if (error || !data) return null;
  return (data.totp || []).find((f) => f.status === "verified") || null;
}

// Iba 6 číslic (medzery a pomlčky z mobilu zahodíme)
function cistyKod(text) {
  return text.replace(/\D/g, "").slice(0, 6);
}


// ===== Druhý krok prihlásenia =====
$("overenieForm").addEventListener("submit", (udalost) => {
  udalost.preventDefault();
  sTlacidlom(udalost.submitter, async () => {
    $("overenieChyba").textContent = "";
    const kod = cistyKod($("kodOverenia").value);
    if (kod.length !== 6) {
      $("overenieChyba").textContent = "Kód má 6 číslic.";
      return;
    }
    const faktor = await zapnuteOverenie();
    if (!faktor) return zobrazPodlaPrihlasenia(); // overenie medzitým niekto vypol
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: faktor.id, code: kod });
    if (error) {
      $("overenieChyba").textContent = "Nesprávny kód. Skús to znova – kód sa mení každých 30 sekúnd.";
      $("kodOverenia").select();
      return;
    }
    await zobrazPodlaPrihlasenia(); // admin.js
  });
});

$("overenieZrusit").addEventListener("click", async () => {
  await db.auth.signOut();
  await zobrazPodlaPrihlasenia();
});


// ===== Nastavenia → Zabezpečenie =====
async function nacitajStav2fa() {
  const faktor = await zapnuteOverenie();
  const zapnute = faktor !== null;
  $("stav2fa").textContent = zapnute
    ? "✅ Dvojstupňové overenie je zapnuté."
    : "⚠️ Dvojstupňové overenie je vypnuté – odporúčam ho zapnúť.";
  $("stav2fa").classList.toggle("zapnute", zapnute);
  $("menuZabezpeceniePopis").textContent = zapnute ? "overenie zapnuté ✓" : "⚠️ odporúčam zapnúť";
  $("zapnut2fa").classList.toggle("skryty", zapnute || novyFaktor2fa !== null);
  $("vypnut2fa").classList.toggle("skryty", !zapnute);
}

function skryZapnutie() {
  novyFaktor2fa = null;
  $("zapnutie2fa").classList.add("skryty");
  $("prvyKod2fa").value = "";
  $("qr2fa").removeAttribute("src");
  $("kluc2fa").textContent = "";
}

$("zapnut2fa").addEventListener("click", (udalost) => {
  sTlacidlom(udalost.currentTarget, async () => {
    // Nedokončené staršie pokusy o zapnutie najprv uprateme
    const { data: zoznam } = await db.auth.mfa.listFactors();
    for (const f of (zoznam && zoznam.all) || []) {
      if (f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Desať Prstov" });
    if (error) {
      return ukazHlasku("Overenie sa nepodarilo zapnúť: " + error.message +
        " (v Supabase skontroluj Authentication → Multi-Factor, či je TOTP povolené).", true);
    }
    novyFaktor2fa = data.id;
    $("qr2fa").src = data.totp.qr_code; // obrázok QR kódu (SVG), ktorý vytvorí Supabase
    $("kluc2fa").textContent = data.totp.secret.replace(/(.{4})/g, "$1 ").trim();
    $("zapnutie2fa").classList.remove("skryty");
    $("zapnut2fa").classList.add("skryty");
    $("prvyKod2fa").focus();
  });
});

$("potvrdit2fa").addEventListener("click", (udalost) => {
  sTlacidlom(udalost.currentTarget, async () => {
    const kod = cistyKod($("prvyKod2fa").value);
    if (!novyFaktor2fa || kod.length !== 6) return ukazHlasku("Zadaj 6-miestny kód z aplikácie v mobile.", true);
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: novyFaktor2fa, code: kod });
    if (error) return ukazHlasku("Nesprávny kód. Skús to znova – kód sa mení každých 30 sekúnd.", true);
    skryZapnutie();
    ukazHlasku("Dvojstupňové overenie je zapnuté. Pri ďalšom prihlásení zadáš aj kód z mobilu.");
    await nacitajStav2fa();
  });
});

$("zrusit2fa").addEventListener("click", (udalost) => {
  sTlacidlom(udalost.currentTarget, async () => {
    if (novyFaktor2fa) await db.auth.mfa.unenroll({ factorId: novyFaktor2fa });
    skryZapnutie();
    await nacitajStav2fa();
  });
});

$("vypnut2fa").addEventListener("click", (udalost) => {
  if (!confirm("Naozaj vypnúť dvojstupňové overenie? Na prihlásenie potom bude stačiť heslo.")) return;
  sTlacidlom(udalost.currentTarget, async () => {
    const faktor = await zapnuteOverenie();
    if (faktor) {
      const { error } = await db.auth.mfa.unenroll({ factorId: faktor.id });
      if (error) return ukazHlasku("Overenie sa nepodarilo vypnúť: " + error.message, true);
    }
    ukazHlasku("Dvojstupňové overenie je vypnuté.");
    await nacitajStav2fa();
  });
});
