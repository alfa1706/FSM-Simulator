const $ = id => document.getElementById(id);
let mesin = null;     // definisi FSM
let riwayat = null;   // daftar state aktif di setiap langkah
let langkah = 0;
let viz = null;

// 1. Membaca dan memvalidasi definisi
function parse(teks) {
  const m = { states: [], alphabet: [], start: [], accept: [], trans: [] };
  let bacaTransisi = false;
  const pecah = s => s.split(",").map(x => x.trim()).filter(Boolean);
  for (const baris of teks.split("\n").map(b => b.trim()).filter(Boolean)) {
    const cocok = baris.match(/^(states|alphabet|start|accept|transitions)\s*:(.*)$/i);
    if (cocok) {
      const kunci = cocok[1].toLowerCase();
      bacaTransisi = kunci === "transitions";
      if (!bacaTransisi) m[kunci] = pecah(cocok[2]);
    } else if (bacaTransisi) {
      const p = pecah(baris);
      if (p.length !== 3) throw new Error("Transisi salah: " + baris);
      const [dari, s, ke] = p;
      m.trans.push({ dari, simbol: s === "eps" ? "ε" : s, ke });
    } else throw new Error("Baris tidak dikenali: " + baris);
  }
  if (!m.states.length) throw new Error("states belum diisi.");
  if (m.states.some(q => !/^\w+$/.test(q))) throw new Error("Nama state hanya boleh huruf, angka, dan _.");
  if (m.alphabet.some(a => a.length !== 1 || /["\\ε]/.test(a))) throw new Error("Setiap simbol harus 1 karakter (bukan \", \\, atau ε).");
  if (m.start.length !== 1) throw new Error("start harus berisi tepat 1 state.");
  for (const q of [...m.start, ...m.accept])
    if (!m.states.includes(q)) throw new Error("State tidak terdaftar: " + q);
  for (const t of m.trans) {
    if (!m.states.includes(t.dari) || !m.states.includes(t.ke)) throw new Error(`State pada transisi ${t.dari} → ${t.ke} tidak terdaftar.`);
    if (t.simbol !== "ε" && !m.alphabet.includes(t.simbol)) throw new Error("Simbol tidak ada di alphabet: " + t.simbol);
  }
  return m;
}

// 2. Logika simulasi (DFA adalah kasus khusus NFA)
function tujuan(m, asal, simbol) {
  return m.trans.filter(t => asal.has(t.dari) && t.simbol === simbol).map(t => t.ke);
}
function closure(m, awal) {
  const hasil = new Set(awal);
  // Set yang bertambah saat di-loop tetap ikut diproses
  for (const q of hasil) tujuan(m, new Set([q]), "ε").forEach(n => hasil.add(n));
  return hasil;
}
function simulasi(m, input) {
  const r = [closure(m, m.start)];
  for (const c of input) r.push(closure(m, tujuan(m, r[r.length - 1], c)));
  return r;
}
function jenis(m) {
  const kunci = m.trans.map(t => t.dari + " " + t.simbol);
  const nfa = m.trans.some(t => t.simbol === "ε") || new Set(kunci).size < kunci.length;
  return nfa ? "NFA" : "DFA";
}

// 3. Diagram
function gambar() {
  if (!viz || !mesin) return;
  const aktif = riwayat ? riwayat[langkah] : new Set();
  let dot = 'digraph { rankdir=LR; bgcolor="transparent"; node [shape=circle, style=filled, fillcolor=white]; _mulai [shape=point, fillcolor=black]; ';
  for (const q of mesin.states) {
    const bentuk = mesin.accept.includes(q) ? "doublecircle" : "circle";
    const warna = aktif.has(q) ? "#7ddc84" : "white";
    dot += `"${q}" [shape=${bentuk}, fillcolor="${warna}"]; `;
  }
  dot += `_mulai -> "${mesin.start[0]}"; `;
  const label = {};   // gabungkan simbol untuk pasangan state yang sama
  for (const t of mesin.trans) {
    const k = `"${t.dari}" -> "${t.ke}"`;
    (label[k] = label[k] || new Set()).add(t.simbol);
  }
  for (const k in label) dot += `${k} [label="${[...label[k]].join(",")}"]; `;
  $("diagram").replaceChildren(viz.renderSVGElement(dot + "}"));
}

// 4. Tampilan simulasi
function tampilkan() {
  const input = $("teks").value;
  $("pita").replaceChildren(...[...input].map((c, i) => {
    const el = document.createElement("span");
    el.textContent = c;
    if (riwayat) el.className = i < langkah ? "selesai" : i === langkah ? "berikut" : "";
    return el;
  }));
  const status = $("status");
  status.className = "";
  $("back").disabled = !riwayat || langkah === 0;
  $("next").disabled = $("run").disabled = !riwayat || langkah === input.length;
  if (!riwayat) status.textContent = "Tekan Start untuk memulai.";
  else {
    const aktif = [...riwayat[langkah]];
    status.textContent = `Langkah ${langkah}/${input.length}. State aktif: {${aktif.join(", ")}}`;
    if (langkah === input.length) {
      const diterima = aktif.some(q => mesin.accept.includes(q));
      status.textContent = diterima ? "ACCEPTED" : "REJECTED";
      status.className = diterima ? "accepted" : "rejected";
    }
  }
  gambar();
}

function buat() {
  riwayat = null;
  langkah = 0;
  try {
    mesin = parse($("definisi").value);
    $("error").textContent = "";
    tampilkan();
    $("error").style.color = "#175c8c";
    $("error").textContent = "Jenis mesin: " + jenis(mesin);
  } catch (e) {
    mesin = null;
    tampilkan();
    $("diagram").textContent = "Perbaiki definisi mesin.";
    $("error").style.color = "";
    $("error").textContent = e.message;
  }
}

$("buat").onclick = buat;
$("definisi").oninput = () => { mesin = riwayat = null; tampilkan(); $("diagram").textContent = "Definisi berubah. Tekan Buat diagram."; };
$("teks").oninput = () => { riwayat = null; langkah = 0; tampilkan(); };
$("start").onclick = () => {
  if (!mesin) buat();
  if (!mesin) return;
  const input = $("teks").value;
  const asing = [...input].find(c => !mesin.alphabet.includes(c));
  riwayat = asing === undefined ? simulasi(mesin, input) : null;
  langkah = 0;
  tampilkan();
  if (asing !== undefined) $("status").textContent = `Simbol "${asing}" tidak ada di alphabet.`;
};
$("next").onclick = () => { langkah++; tampilkan(); };
$("back").onclick = () => { langkah--; tampilkan(); };
$("run").onclick = () => { langkah = riwayat.length - 1; tampilkan(); };

buat();
if (window.Viz) Viz.instance().then(v => { viz = v; gambar(); });
else $("diagram").textContent = "Pustaka diagram gagal dimuat. Periksa koneksi internet.";
