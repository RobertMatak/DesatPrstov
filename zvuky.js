// ===== Desať Prstov – zvuky (fáza 26) =====
// Žiak si zvuky zapína na stránke „Môj avatar“ (🔕 / 🔔), predvolene sú vypnuté.
// Nastavenie sa ukladá k žiakovi do databázy, takže platí na každom počítači.
// Učiteľ ich môže v admine vypnúť pre všetkých naraz (napr. keď deti nemajú slúchadlá).
//  - „ťuk“ pri každom zlom písmene
//  - gong na konci testu rýchlosti
// Zvuky vytvára prehliadač sám (Web Audio), nepotrebujeme žiadne súbory.

let zvukyZiaka = false;   // žiak si ich zapol (udaje_pre_ziaka → zvuky)
let zvukyPovolene = true; // učiteľ ich nevypol (udaje_pre_ziaka → zvuky_povolene)
let audioKontext = null;

const zvukyZapnute = () => zvukyZiaka && zvukyPovolene;

// Po načítaní údajov žiaka (volá pribehy.js)
function nastavZvuky(udaje) {
  if ("zvuky" in udaje) zvukyZiaka = !!udaje.zvuky;
  if ("zvuky_povolene" in udaje) zvukyPovolene = udaje.zvuky_povolene !== false;
  vykresliPrepinacZvukov();
}

// Prehliadač dovolí zvuk až po kliknutí alebo stlačení klávesu, preto ho
// pripravujeme pri písaní a pri prepnutí zvukov.
function pripravZvuk() {
  if (!zvukyZapnute()) return;
  try {
    audioKontext = audioKontext || new (window.AudioContext || window.webkitAudioContext)();
    if (audioKontext.state === "suspended") audioKontext.resume();
  } catch (chyba) {}
}

// Krátky tichý „ťuk“ pri zlom písmene
function zvukChyby() {
  if (!zvukyZapnute()) return;
  pripravZvuk();
  if (!audioKontext) return;
  try {
    const t = audioKontext.currentTime;
    const osc = audioKontext.createOscillator();
    const zosilnenie = audioKontext.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    zosilnenie.gain.setValueAtTime(0.0001, t);
    zosilnenie.gain.exponentialRampToValueAtTime(0.25, t + 0.005);
    zosilnenie.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(zosilnenie).connect(audioKontext.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  } catch (chyba) {}
}

// Dva tóny „ding-dong“, ktoré pomaly doznejú (koniec testu)
function zahrajGong() {
  if (!zvukyZapnute()) return;
  pripravZvuk();
  if (!audioKontext) return;
  try {
    const t = audioKontext.currentTime;
    const ton = (frekvencia, zaciatok, hlasitost) => {
      const osc = audioKontext.createOscillator();
      const zosilnenie = audioKontext.createGain();
      osc.type = "sine";
      osc.frequency.value = frekvencia;
      zosilnenie.gain.setValueAtTime(0.0001, t + zaciatok);
      zosilnenie.gain.exponentialRampToValueAtTime(hlasitost, t + zaciatok + 0.02);
      zosilnenie.gain.exponentialRampToValueAtTime(0.0001, t + zaciatok + 1.6);
      osc.connect(zosilnenie).connect(audioKontext.destination);
      osc.start(t + zaciatok);
      osc.stop(t + zaciatok + 1.7);
    };
    ton(784, 0, 0.3);      // G5
    ton(1568, 0, 0.08);    // vyšší alikvotný tón, aby to znelo ako zvonček
    ton(523, 0.4, 0.3);    // C5
    ton(1046, 0.4, 0.08);
  } catch (chyba) {}
}

// ----- Prepínač 🔕 / 🔔 na stránke Môj avatar -----
function vykresliPrepinacZvukov() {
  const b = document.getElementById("zvukyPrepinac");
  if (!b) return;
  if (!zvukyPovolene) {
    b.textContent = "🔕 Zvuky vypol učiteľ";
    b.disabled = true;
  } else {
    b.textContent = zvukyZiaka ? "🔔 Zvuky zapnuté" : "🔕 Zvuky vypnuté";
    b.disabled = false;
  }
  b.classList.toggle("zapnute", zvukyZapnute());
  b.title = zvukyPovolene ? "Ťuk pri chybe a gong na konci testu – kliknutím prepneš" : "";
}

document.getElementById("zvukyPrepinac").addEventListener("click", () => {
  zvukyZiaka = !zvukyZiaka;
  vykresliPrepinacZvukov();
  if (zvukyZiaka) {
    pripravZvuk();
    zahrajGong(); // ukážka, ako to znie
  }
  if (kodZiaka) { // ziak.js
    try {
      db.rpc("nastav_zvuky", { p_kod: kodZiaka, p_zapnute: zvukyZiaka }).then(() => {}, () => {});
    } catch (chyba) {}
  }
});
