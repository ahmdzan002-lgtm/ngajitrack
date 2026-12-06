/**
 * ============================================================================
 * NGAJITRACK — API CLIENT TURBO (GAS REST + IN-FLIGHT DEDUP + SWR + DEMO DB)
 * ============================================================================
 * Skill Aktif:
 *  - gas-pro-api        : POST text/plain;charset=utf-8 (bebas CORS preflight)
 *  - gas-scale-turbo    : Deduplikasi in-flight + _writeEpoch, Batch Read,
 *                         SWR Freshness TTL + Fingerprint anti re-render ganda
 *  - gas-instant-ux-pro : AbortController timeout, retry baca, idempotensi reqId
 * ============================================================================
 */
(function () {
  const DEMO_KEY = 'ngajitrack_demo_db_v2';
  const CACHE_KEY = 'ngajitrack_swr_cache_v2';
  const SESSION_KEY = 'ngajitrack_session_v1';

  const _inflight = {};
  let _writeEpoch = 0;

  const perf = {
    lastMs: 0,
    lastNetMs: 0,
    lastSource: 'Instan',
    syncing: 0,
    listeners: []
  };

  function notifyPerf() {
    perf.listeners.forEach(function (fn) { try { fn(perf); } catch (e) {} });
  }

  function onPerfChange(fn) {
    perf.listeners.push(fn);
  }

  function getGasUrl() {
    const cfg = window.NGAJITRACK_CONFIG || {};
    return String(cfg.GAS_URL || '').trim();
  }

  function isDemoMode() {
    return !getGasUrl();
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRupiah(n) {
    const num = Math.round(Number(n) || 0);
    return 'Rp ' + num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BULAN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

  function todayIso() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function currentPeriode() { return todayIso().slice(0, 7); }

  function formatTanggalId(iso, withDay) {
    if (!iso) return '-';
    const parts = String(iso).slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const base = Number(parts[2]) + ' ' + BULAN_SHORT[Number(parts[1]) - 1] + ' ' + parts[0];
    return withDay ? (HARI_ID[d.getDay()] + ', ' + base) : base;
  }

  function formatPeriodeId(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '-';
    const p = ym.split('-');
    return BULAN_ID[Number(p[1]) - 1] + ' ' + p[0];
  }

  function initials(nama) {
    const words = String(nama || 'S').trim().split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  }

  function normalizeWa62(raw) {
    let d = String(raw || '').replace(/[^\d]/g, '');
    if (!d) return '';
    if (d.startsWith('0')) d = '62' + d.slice(1);
    if (d.startsWith('8')) d = '62' + d;
    return d;
  }

  function validateWa62(raw) {
    const n = normalizeWa62(raw);
    return /^628\d{7,13}$/.test(n) ? n : '';
  }

  function makeReqId() {
    return 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  }

  function quickHash(obj) {
    const s = JSON.stringify(obj || {});
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return (h >>> 0).toString(36) + '_' + s.length;
  }

  function hitungPotongan(nominalAsal, tipe, nilai) {
    const asal = Math.max(0, Math.round(Number(nominalAsal) || 0));
    const t = String(tipe || '').toUpperCase();
    const n = Math.max(0, Number(nilai) || 0);
    let pot = 0;
    if (t === 'GRATIS') pot = asal;
    else if (t === 'PERSEN') pot = Math.min(asal, Math.round((asal * Math.min(100, n)) / 100));
    else if (t === 'NOMINAL') pot = Math.min(asal, Math.round(n));
    return { jumlahAsal: asal, potongan: pot, jumlah: Math.max(0, asal - pot) };
  }

  // ==========================================================================
  // SEED DATA MODE DEMO LOKAL (LENGKAP DENGAN BEASISWA, KWITANSI, & RAPOR)
  // ==========================================================================
  function createDefaultDemoDb() {
    const today = todayIso();
    const ym = currentPeriode();
    const dNow = new Date();
    const h3 = new Date(dNow.getTime() + 2 * 86400000);
    const jtSoon = h3.getFullYear() + '-' + String(h3.getMonth() + 1).padStart(2, '0') + '-' + String(h3.getDate()).padStart(2, '0');
    const prevDate = new Date(dNow.getTime() - 10 * 86400000);
    const jtOverdue = prevDate.getFullYear() + '-' + String(prevDate.getMonth() + 1).padStart(2, '0') + '-' + String(prevDate.getDate()).padStart(2, '0');

    const santri = [
      { id: 'SNT-01', nama: 'Ahmad Fauzan', kelas: 'Kelas Sore', level: 'Iqra 4 · Hal. 12', noWa: '6281234567890', emailOrtu: 'budi.santoso@email.com', namaOrtu: 'Bpk. Budi Santoso', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-02', nama: 'Siti Aisyah', kelas: 'Kelas Sore', level: 'Juz 30 · An-Naba 1-15', noWa: '6281398765432', emailOrtu: 'ratna.wijaya@email.com', namaOrtu: 'Ibu Ratna Wijaya', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-03', nama: 'Muhammad Rizky', kelas: 'Kelas Sore', level: 'Iqra 3 · Hal. 24', noWa: '6285711223344', emailOrtu: 'hendra.kusuma@email.com', namaOrtu: 'Bpk. Hendra Kusuma', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-04', nama: 'Nadia Fatimah', kelas: 'Kelas Sore', level: 'Juz 30 · Al-Mulk 1-10', noWa: '6282155667788', emailOrtu: 'dewi.lestari@email.com', namaOrtu: 'Ibu Dewi Lestari', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-05', nama: 'Bagas Pratama', kelas: 'Kelas Sore', level: 'Iqra 5 · Hal. 08', noWa: '6281944332211', emailOrtu: 'agus.setiawan@email.com', namaOrtu: 'Bpk. Agus Setiawan', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-06', nama: 'Dina Kusuma', kelas: 'Kelas Sore', level: 'Iqra 2 · Hal. 19', noWa: '6281277889900', emailOrtu: 'sri.rahayu@email.com', namaOrtu: 'Ibu Sri Rahayu', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-07', nama: 'Zaki Hakim', kelas: 'Kelas Sore', level: 'Juz 30 · An-Naziat 1-20', noWa: '6281566778899', emailOrtu: 'irfan.hakim@email.com', namaOrtu: 'Bpk. Irfan Hakim', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true },
      { id: 'SNT-08', nama: 'Umar Al-Faruq', kelas: 'Kelas Sore', level: 'Iqra 4 · Hal. 05', noWa: '6281344556677', emailOrtu: 'faruq.family@email.com', namaOrtu: 'Bpk. Ahmad Faruq', potonganTipe: 'NOMINAL', potonganNilai: 50000, optOutWa: false, aktif: true }
    ];

    const episodes = [
      { id: 'EPS-01', urutan: 1, kode: 'Ep. 1', judul: 'Makhraj Huruf Hijaiyah', deskripsi: 'Pengenalan tempat keluarnya huruf hijaiyah dasar dan latihan pelafalan yang tepat.', prasyaratId: '', status: 'Selesai', materi: [{ tipe: 'PDF', judul: 'Modul_Makhraj_Dasar.pdf', info: 'PDF · 1.1 MB', url: 'https://drive.google.com' }] },
      { id: 'EPS-02', urutan: 2, kode: 'Ep. 2', judul: 'Hukum Nun Sukun & Tanwin', deskripsi: 'Mempelajari Idzhar, Idgham, Iqlab, dan Ikhfa beserta praktik ayat pendek.', prasyaratId: 'EPS-01', status: 'Selesai', materi: [{ tipe: 'PDF', judul: 'Ringkasan_Nun_Sukun.pdf', info: 'PDF · 920 KB', url: 'https://drive.google.com' }] },
      {
        id: 'EPS-03', urutan: 3, kode: 'Ep. 3', judul: "Mad Thabi'i",
        deskripsi: "Pengenalan panjang bacaan 2 harakat pada huruf Alif, Wawu, dan Ya' sukun beserta latihan ayat pendek.",
        prasyaratId: 'EPS-02', status: 'Berjalan',
        materi: [
          { tipe: 'PDF', judul: 'Modul_Mad_Thabii.pdf', info: 'PDF · 1.2 MB', url: 'https://drive.google.com' },
          { tipe: 'Audio', judul: 'Contoh_Bacaan_Mad.mp3', info: 'Audio · 03:45', url: 'https://drive.google.com' },
          { tipe: 'Link', judul: 'Video Penjelasan Makhraj & Mad', info: 'Link Eksternal', url: 'https://youtube.com' }
        ]
      },
      { id: 'EPS-04', urutan: 4, kode: 'Ep. 4', judul: 'Qalqalah', deskripsi: 'Mempelajari 5 huruf Qalqalah (Sughra & Kubra) beserta latihan tajwid pada Juz 30.', prasyaratId: 'EPS-03', status: 'Terkunci', materi: [{ tipe: 'PDF', judul: 'Modul_Qalqalah.pdf', info: 'PDF · 840 KB', url: 'https://drive.google.com' }] }
    ];

    const progres = [];
    santri.forEach(function (s, idx) {
      progres.push({ id: 'PRG-1-' + idx, episodeId: 'EPS-01', santriId: s.id, selesai: true, tanggalSelesai: today });
      progres.push({ id: 'PRG-2-' + idx, episodeId: 'EPS-02', santriId: s.id, selesai: true, tanggalSelesai: today });
      progres.push({ id: 'PRG-3-' + idx, episodeId: 'EPS-03', santriId: s.id, selesai: idx < 5, tanggalSelesai: idx < 5 ? today : '' });
    });

    const absensi = [];
    const dayList = [today];
    for (let offset = 7; offset <= 21; offset += 7) {
      const dd = new Date(dNow.getTime() - offset * 86400000);
      const iso = dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0') + '-' + String(dd.getDate()).padStart(2, '0');
      if (iso.slice(0, 7) === ym) dayList.push(iso);
    }
    dayList.forEach(function (tgl, dIdx) {
      santri.forEach(function (s, sIdx) {
        let st = 'H';
        if (dIdx === 0 && sIdx === 2) st = 'I';
        else if (dIdx === 0 && sIdx === 5) st = 'A';
        else if (dIdx > 0 && (sIdx + dIdx) % 7 === 0) st = 'I';
        absensi.push({ id: 'ABS-' + dIdx + '-' + sIdx, tanggal: tgl, santriId: s.id, status: st, catatan: '' });
      });
    });

    const jurnal = [{
      id: 'JRN-01', tanggal: today, sesi: 'Sesi Sore 1 (15:30 - 16:45)',
      episodeId: 'EPS-03', episodeJudul: "Ep. 3: Mad Thabi'i",
      materi: "Pengenalan panjang bacaan 2 harakat (Mad Thabi'i) & praktik bacaan surat Al-Ma'un.",
      catatan: '6 santri hadir, 1 izin, 1 alpa.',
      teksWa: '*LAPORAN HARIAN NGAJITRACK*\nTanggal: ' + formatTanggalId(today) + "\nSesi: Sesi Sore 1 (15:30 - 16:45)\nEpisode: Ep. 3: Mad Thabi'i\nMateri: Pengenalan panjang bacaan 2 harakat (Mad Thabi'i) & praktik bacaan surat Al-Ma'un.\nKehadiran: 6 hadir, 1 izin, 1 alpa",
      dicatatOleh: 'Ustadz Fauzan'
    }];

    const nilai = [
      { id: 'NIL-01', tanggal: today, santriId: 'SNT-01', jenis: 'Setoran', kelancaran: 5, tajwid: 4, nilaiKuis: 0, catatan: 'Bacaan lancar, mad konsisten 2 harakat.', dinilaiOleh: 'Ustadz Fauzan' },
      { id: 'NIL-02', tanggal: today, santriId: 'SNT-02', jenis: 'Setoran', kelancaran: 5, tajwid: 5, nilaiKuis: 0, catatan: 'Hafalan An-Naba 1-15 sangat mutqin.', dinilaiOleh: 'Ustadz Fauzan' },
      { id: 'NIL-03', tanggal: today, santriId: 'SNT-03', jenis: 'Kuis', kelancaran: 0, tajwid: 0, nilaiKuis: 85, catatan: 'Paham hukum nun sukun.', dinilaiOleh: 'Ustadz Fauzan' }
    ];

    const tagihan = [
      { id: 'TGH-01', santriId: 'SNT-01', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtSoon, status: 'Lunas', tanggalTerbit: today, tanggalLunas: today, noKwitansi: 'KW-2026-000001', keterangan: '' },
      { id: 'TGH-02', santriId: 'SNT-02', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtSoon, status: 'Belum', tanggalTerbit: today, tanggalLunas: '', noKwitansi: '', keterangan: '' },
      { id: 'TGH-03', santriId: 'SNT-03', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtOverdue, status: 'Menunggak', tanggalTerbit: today, tanggalLunas: '', noKwitansi: '', keterangan: '' },
      { id: 'TGH-04', santriId: 'SNT-04', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtSoon, status: 'Lunas', tanggalTerbit: today, tanggalLunas: today, noKwitansi: 'KW-2026-000002', keterangan: '' },
      { id: 'TGH-05', santriId: 'SNT-05', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtSoon, status: 'Lunas', tanggalTerbit: today, tanggalLunas: today, noKwitansi: 'KW-2026-000003', keterangan: '' },
      { id: 'TGH-06', santriId: 'SNT-06', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtSoon, status: 'Belum', tanggalTerbit: today, tanggalLunas: '', noKwitansi: '', keterangan: '' },
      { id: 'TGH-07', santriId: 'SNT-07', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 0, jumlah: 150000, jatuhTempo: jtSoon, status: 'Lunas', tanggalTerbit: today, tanggalLunas: today, noKwitansi: 'KW-2026-000004', keterangan: '' },
      { id: 'TGH-08', santriId: 'SNT-08', periode: ym, kodeTagihan: ym, namaTagihan: 'Kas Bulanan ' + ym, jumlahAsal: 150000, potongan: 50000, jumlah: 100000, jatuhTempo: jtOverdue, status: 'Menunggak', tanggalTerbit: today, tanggalLunas: '', noKwitansi: '', keterangan: 'Potongan Rp 50.000' }
    ];

    const pembayaran = [
      { id: 'PBY-01', tagihanId: 'TGH-01', santriId: 'SNT-01', jumlah: 150000, metode: 'Transfer', tanggalBayar: today, noKwitansi: 'KW-2026-000001', verifKode: 'DEMO9F2A1C7E' },
      { id: 'PBY-02', tagihanId: 'TGH-04', santriId: 'SNT-04', jumlah: 150000, metode: 'Tunai', tanggalBayar: today, noKwitansi: 'KW-2026-000002', verifKode: 'DEMO4B8E2D1A' },
      { id: 'PBY-03', tagihanId: 'TGH-05', santriId: 'SNT-05', jumlah: 150000, metode: 'Transfer', tanggalBayar: today, noKwitansi: 'KW-2026-000003', verifKode: 'DEMO7C3F9A5B' },
      { id: 'PBY-04', tagihanId: 'TGH-07', santriId: 'SNT-07', jumlah: 150000, metode: 'Tunai', tanggalBayar: today, noKwitansi: 'KW-2026-000004', verifKode: 'DEMO1E6D4B8C' }
    ];

    return {
      pins: { admin: '123456', staf: '654321' },
      secretsInfo: { fonnteAda: false, fonnteMasked: '' },
      settings: {
        namaLembaga: 'NgajiTrack',
        namaUstadz: 'Ustadz Fauzan',
        namaStaf: 'Asisten Pengajar',
        namaKelasDefault: 'Kelas Sore',
        nominalKas: 150000,
        tanggalJatuhTempo: 10,
        templatePengingat: "Assalamu'alaikum Bapak/Ibu wali santri {nama}.\nMengingatkan pembayaran kas TPA bulan ini sebesar {nominal}.\nMohon dapat diselesaikan sebelum jatuh tempo ({jatuh_tempo}).\nTerima kasih atas perhatian dan kerjasamanya.",
        templateRekap: '*Rekap Bulanan NgajiTrack - {bulan}*\nKelas: {kelas}\nRata-rata Kehadiran: {kehadiran}\nTotal Episode Selesai: {episode} Episode\nStatus Kas: {lunas} Santri Lunas, {belum} Santri Belum Lunas',
        notifWaAktif: true,
        notifEmailAktif: true,
        driveRootUrl: ''
      },
      santri: santri,
      episodes: episodes,
      progres: progres,
      absensi: absensi,
      jurnal: jurnal,
      nilai: nilai,
      tagihan: tagihan,
      pembayaran: pembayaran,
      notifikasi: []
    };
  }

  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(DEMO_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    const fresh = createDefaultDemoDb();
    saveDemoDb(fresh);
    return fresh;
  }

  function saveDemoDb(db) {
    try { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); } catch (e) {}
  }

  function demoPayload(db, user) {
    const today = todayIso();
    const tagihan = db.tagihan.map(function (t) {
      const copy = Object.assign({}, t);
      if (copy.status === 'Belum' && copy.jatuhTempo && copy.jatuhTempo < today) copy.status = 'Menunggak';
      return copy;
    });
    return {
      today: today,
      user: user,
      settings: db.settings,
      secretsInfo: user.role === 'admin' ? db.secretsInfo : {},
      santri: db.santri,
      episodes: db.episodes.slice().sort(function (a, b) { return a.urutan - b.urutan; }),
      progres: db.progres,
      absensi: db.absensi,
      jurnal: db.jurnal.slice().sort(function (a, b) { return b.tanggal.localeCompare(a.tanggal); }),
      nilai: user.role === 'admin' ? db.nilai : [],
      tagihan: tagihan,
      pembayaran: user.role === 'admin' ? db.pembayaran : [],
      notifikasi: user.role === 'admin' ? db.notifikasi : []
    };
  }

  function encodeDemoRaporToken(santriId, periode) {
    return btoa(santriId + '|' + periode).replace(/=+$/, '') + '.DEMORPR8A2F';
  }

  function runDemoAction(action, data, session) {
    const t0 = performance.now ? performance.now() : Date.now();
    const db = loadDemoDb();
    const user = session && session.user;

    function finish(obj) {
      perf.lastMs = Math.max(0, Math.round((performance.now ? performance.now() : Date.now()) - t0));
      perf.lastSource = 'Demo · 0ms';
      notifyPerf();
      return obj;
    }

    if (action === 'auth.loginPin') {
      const pin = String((data && data.pin) || '').trim();
      if (!/^\d{6}$/.test(pin)) return finish({ success: false, message: 'PIN harus berupa 6 digit angka.' });
      let role = null;
      if (pin === db.pins.admin) role = 'admin';
      else if (pin === db.pins.staf) role = 'staf';
      if (!role) return finish({ success: false, message: 'PIN salah. Mode Demo: Admin = ' + db.pins.admin + ', Staf = ' + db.pins.staf });
      const u = { role: role, nama: role === 'admin' ? db.settings.namaUstadz : db.settings.namaStaf };
      return finish({ success: true, token: 'demo_' + role + '_' + Date.now(), user: u, data: demoPayload(db, u) });
    }

    if (action === 'kwitansi.verify') {
      const parts = String((data && data.kode) || '').split('.');
      const pby = db.pembayaran.find(function (p) { return p.noKwitansi === parts[0] && p.verifKode === parts[1]; });
      if (!pby) return finish({ success: false, message: 'Kode kwitansi tidak ditemukan atau tidak valid.' });
      const s = db.santri.find(function (x) { return x.id === pby.santriId; });
      const masked = s ? s.nama.split(/\s+/).map(function (w) { return w[0] + '***'; }).join(' ') : 'Santri';
      return finish({ success: true, data: { valid: true, noKwitansi: pby.noKwitansi, namaSamaran: masked, jumlah: pby.jumlah, tanggalBayar: pby.tanggalBayar, metode: pby.metode } });
    }

    if (action === 'rapor.verify') {
      try {
        const parts = String((data && data.kode) || '').split('.');
        if (parts[1] !== 'DEMORPR8A2F') return finish({ success: false, message: 'Kode rapor tidak sah.' });
        let b = parts[0]; while (b.length % 4) b += '=';
        const sp = atob(b).split('|');
        const s = db.santri.find(function (x) { return x.id === sp[0]; });
        if (!s) return finish({ success: false, message: 'Santri tidak ditemukan.' });
        const abs = db.absensi.filter(function (a) { return a.santriId === s.id && a.tanggal.slice(0, 7) === sp[1]; });
        const epDone = db.progres.filter(function (p) { return p.santriId === s.id && p.selesai; }).length;
        const nil = db.nilai.filter(function (n) { return n.santriId === s.id; }).slice(0, 5);
        return finish({
          success: true,
          data: {
            valid: true, lembaga: db.settings.namaLembaga, ustadz: db.settings.namaUstadz, periode: sp[1],
            nama: s.nama, kelas: s.kelas, level: s.level,
            hadir: abs.filter(function (a) { return a.status === 'H'; }).length,
            izin: abs.filter(function (a) { return a.status === 'I'; }).length,
            alpa: abs.filter(function (a) { return a.status === 'A'; }).length,
            episodeSelesai: epDone, nilaiTerbaru: nil
          }
        });
      } catch (e) { return finish({ success: false, message: 'Tautan rapor rusak.' }); }
    }

    if (!user) return finish({ success: false, code: 'UNAUTHORIZED', message: 'Silakan masuk dengan PIN terlebih dahulu.' });

    const adminOnly = ['episode.save', 'episode.delete', 'progres.saveEpisode', 'nilai.save', 'tagihan.generateMonth', 'tagihan.markPaid', 'tagihan.cancel', 'notif.sendReminder', 'notif.testWa', 'santri.save', 'santri.toggleActive', 'settings.save', 'settings.changePin', 'settings.saveSecrets', 'jurnal.delete', 'rapor.createLink', 'migrasi.dryRun', 'migrasi.execute'];
    if (adminOnly.indexOf(action) !== -1 && user.role !== 'admin') {
      return finish({ success: false, message: 'Akses ditolak. Fitur ini khusus Admin (Pengajar).' });
    }

    switch (action) {
      case 'bootstrap':
        return finish({ success: true, data: demoPayload(db, user) });

      case 'absensi.saveBatch': {
        const tgl = String(data.tanggal || todayIso()).slice(0, 10);
        const items = Array.isArray(data.items) ? data.items : [];
        items.forEach(function (it) {
          const idx = db.absensi.findIndex(function (a) { return a.tanggal === tgl && a.santriId === it.santriId; });
          if (idx >= 0) db.absensi[idx].status = it.status;
          else db.absensi.push({ id: 'ABS-' + Date.now() + '-' + it.santriId, tanggal: tgl, santriId: it.santriId, status: it.status, catatan: '' });
        });
        saveDemoDb(db);
        return finish({ success: true, message: 'Absensi tanggal ' + formatTanggalId(tgl) + ' tersimpan (' + items.length + ' santri).' });
      }

      case 'jurnal.save': {
        if (!String(data.materi || '').trim()) return finish({ success: false, message: 'Ringkasan materi wajib diisi.' });
        const id = data.tempId || ('JRN-' + Date.now());
        db.jurnal.unshift({
          id: id, tanggal: String(data.tanggal || todayIso()).slice(0, 10),
          sesi: data.sesi || 'Sesi Sore', episodeId: data.episodeId || '',
          episodeJudul: data.episodeJudul || '', materi: data.materi,
          catatan: data.catatan || '', teksWa: data.teksWa || '', dicatatOleh: user.nama
        });
        saveDemoDb(db);
        return finish({ success: true, message: 'Jurnal mengajar berhasil disimpan.', data: { id: id } });
      }

      case 'jurnal.delete': {
        db.jurnal = db.jurnal.filter(function (j) { return j.id !== data.id; });
        saveDemoDb(db);
        return finish({ success: true, message: 'Jurnal dihapus.' });
      }

      case 'episode.save': {
        if (!String(data.judul || '').trim()) return finish({ success: false, message: 'Judul episode wajib diisi.' });
        if (data.id) {
          const ep = db.episodes.find(function (e) { return e.id === data.id; });
          if (ep) Object.assign(ep, { urutan: Number(data.urutan || ep.urutan), kode: data.kode || ep.kode, judul: data.judul, deskripsi: data.deskripsi || '', prasyaratId: data.prasyaratId || '', status: data.status || ep.status, materi: data.materi || ep.materi });
        } else {
          const n = db.episodes.length + 1;
          db.episodes.push({ id: 'EPS-' + Date.now(), urutan: Number(data.urutan || n), kode: data.kode || ('Ep. ' + n), judul: data.judul, deskripsi: data.deskripsi || '', prasyaratId: data.prasyaratId || '', status: data.status || 'Terkunci', materi: data.materi || [] });
        }
        saveDemoDb(db);
        return finish({ success: true, message: 'Data episode tersimpan.' });
      }

      case 'episode.delete': {
        db.episodes = db.episodes.filter(function (e) { return e.id !== data.id; });
        saveDemoDb(db);
        return finish({ success: true, message: 'Episode dihapus.' });
      }

      case 'progres.saveEpisode': {
        const ep = db.episodes.find(function (e) { return e.id === data.episodeId; });
        if (!ep) return finish({ success: false, message: 'Episode tidak ditemukan.' });
        if (ep.prasyaratId) {
          const pre = db.episodes.find(function (e) { return e.id === ep.prasyaratId; });
          if (pre && pre.status !== 'Selesai') return finish({ success: false, message: 'Episode terkunci. Selesaikan ' + pre.judul + ' terlebih dahulu.' });
        }
        const ids = Array.isArray(data.santriIdsSelesai) ? data.santriIdsSelesai : [];
        db.progres = db.progres.filter(function (p) { return p.episodeId !== data.episodeId; });
        db.santri.filter(function (s) { return s.aktif; }).forEach(function (s) {
          const done = ids.indexOf(s.id) !== -1;
          db.progres.push({ id: 'PRG-' + data.episodeId + '-' + s.id, episodeId: data.episodeId, santriId: s.id, selesai: done, tanggalSelesai: done ? todayIso() : '' });
        });
        if (data.tandaiEpisodeSelesai) {
          ep.status = 'Selesai';
          db.episodes.forEach(function (other) {
            if (other.prasyaratId === ep.id && other.status === 'Terkunci') other.status = 'Berjalan';
          });
        }
        saveDemoDb(db);
        return finish({ success: true, message: data.tandaiEpisodeSelesai ? 'Episode selesai & episode berikutnya terbuka!' : 'Checklist progres santri tersimpan.' });
      }

      case 'nilai.save': {
        if (!data.santriId) return finish({ success: false, message: 'Pilih santri terlebih dahulu.' });
        if (data.jenis === 'Setoran' && (!data.kelancaran || !data.tajwid)) return finish({ success: false, message: 'Pilih skala kelancaran & tajwid (1–5).' });
        if (data.jenis === 'Kuis' && (data.nilaiKuis === '' || Number(data.nilaiKuis) < 0 || Number(data.nilaiKuis) > 100)) return finish({ success: false, message: 'Nilai kuis harus 0–100.' });
        db.nilai.unshift({
          id: data.tempId || ('NIL-' + Date.now()),
          tanggal: String(data.tanggal || todayIso()).slice(0, 10),
          santriId: data.santriId, jenis: data.jenis,
          kelancaran: Number(data.kelancaran || 0), tajwid: Number(data.tajwid || 0),
          nilaiKuis: Number(data.nilaiKuis || 0), catatan: data.catatan || '', dinilaiOleh: user.nama
        });
        saveDemoDb(db);
        return finish({ success: true, message: 'Penilaian ' + data.jenis + ' berhasil disimpan.' });
      }

      case 'tagihan.generateMonth': {
        const periode = String(data.periode || currentPeriode());
        const nominal = Number(data.nominal || db.settings.nominalKas || 0);
        if (nominal <= 0) return finish({ success: false, message: 'Nominal kas tidak boleh nol.' });
        const tglJt = Math.min(28, Math.max(1, Number(db.settings.tanggalJatuhTempo || 10)));
        const jt = periode + '-' + String(tglJt).padStart(2, '0');
        let created = 0;
        db.santri.filter(function (s) { return s.aktif; }).forEach(function (s) {
          if (db.tagihan.some(function (t) { return t.santriId === s.id && t.periode === periode; })) return;
          const hit = hitungPotongan(nominal, s.potonganTipe, s.potonganNilai);
          const gratis = hit.jumlah === 0;
          db.tagihan.push({
            id: 'TGH-' + Date.now() + '-' + s.id, santriId: s.id, periode: periode, kodeTagihan: periode,
            namaTagihan: 'Kas Bulanan ' + periode, jumlahAsal: hit.jumlahAsal, potongan: hit.potongan, jumlah: hit.jumlah,
            jatuhTempo: jt, status: gratis ? 'Lunas' : (jt < todayIso() ? 'Menunggak' : 'Belum'),
            tanggalTerbit: todayIso(), tanggalLunas: gratis ? todayIso() : '',
            noKwitansi: gratis ? 'BEASISWA' : '', keterangan: hit.potongan ? ('Potongan ' + formatRupiah(hit.potongan)) : ''
          });
          created++;
        });
        saveDemoDb(db);
        return finish({ success: true, message: created ? (created + ' tagihan periode ' + formatPeriodeId(periode) + ' diterbitkan.') : 'Semua santri aktif sudah memiliki tagihan di bulan ini.' });
      }

      case 'tagihan.markPaid': {
        const t = db.tagihan.find(function (x) { return x.id === data.tagihanId; });
        if (!t) return finish({ success: false, message: 'Tagihan tidak ditemukan.' });
        if (t.status === 'Lunas') return finish({ success: true, message: 'Tagihan sudah Lunas.', data: { noKwitansi: t.noKwitansi } });
        const urut = db.pembayaran.length + 1;
        const noKw = 'KW-' + todayIso().slice(0, 4) + '-' + String(urut).padStart(6, '0');
        const kode = 'DEMO' + Math.random().toString(36).slice(2, 10).toUpperCase();
        t.status = 'Lunas';
        t.tanggalLunas = todayIso();
        t.noKwitansi = noKw;
        db.pembayaran.push({ id: 'PBY-' + Date.now(), tagihanId: t.id, santriId: t.santriId, jumlah: t.jumlah, metode: data.metode || 'Tunai/Transfer', tanggalBayar: todayIso(), noKwitansi: noKw, verifKode: kode });
        saveDemoDb(db);
        return finish({ success: true, message: 'Tagihan ditandai Lunas (' + noKw + ').', data: { noKwitansi: noKw, verifKode: kode } });
      }

      case 'tagihan.cancel': {
        const t = db.tagihan.find(function (x) { return x.id === data.tagihanId; });
        if (!t) return finish({ success: false, message: 'Tagihan tidak ditemukan.' });
        if (t.status === 'Lunas') return finish({ success: false, message: 'Tagihan yang sudah Lunas tidak bisa dibatalkan.' });
        db.tagihan = db.tagihan.filter(function (x) { return x.id !== data.tagihanId; });
        saveDemoDb(db);
        return finish({ success: true, message: 'Tagihan berhasil dibatalkan.' });
      }

      case 'rapor.createLink': {
        if (!data.santriId) return finish({ success: false, message: 'Santri belum dipilih.' });
        return finish({ success: true, data: { kode: encodeDemoRaporToken(data.santriId, data.periode || currentPeriode()) } });
      }

      case 'notif.sendReminder': {
        const targets = Array.isArray(data.targets) ? data.targets : [];
        if (!targets.length) return finish({ success: false, message: 'Pilih minimal 1 penerima.' });
        targets.forEach(function (t) {
          db.notifikasi.unshift({ id: 'NTF-' + Date.now() + '-' + t.santriId, tanggal: todayIso(), kanal: data.kanal, santriId: t.santriId, tujuan: t.noWa || t.emailOrtu || '-', jenis: 'MANUAL', status: 'Terkirim (Demo)' });
        });
        saveDemoDb(db);
        return finish({ success: true, message: targets.length + ' pengingat terkirim ke antrean via ' + data.kanal + ' (Mode Demo).' });
      }

      case 'notif.testWa': {
        if (!validateWa62(data.noWa)) return finish({ success: false, message: 'Format nomor WA harus 628xxx.' });
        return finish({ success: true, message: 'Uji kirim WA disimulasikan ke ' + validateWa62(data.noWa) + ' (Mode Demo).' });
      }

      case 'santri.save': {
        if (!String(data.nama || '').trim()) return finish({ success: false, message: 'Nama santri wajib diisi.' });
        const wa = data.noWa ? validateWa62(data.noWa) : '';
        if (data.noWa && !wa) return finish({ success: false, message: 'Nomor WA harus format 628xxx (contoh: 6281234567890).' });
        const payloadSantri = {
          nama: data.nama.trim(), kelas: data.kelas || db.settings.namaKelasDefault,
          level: data.level || 'Iqra 1', noWa: wa, emailOrtu: data.emailOrtu || '',
          namaOrtu: data.namaOrtu || '', potonganTipe: data.potonganTipe || '',
          potonganNilai: Number(data.potonganNilai || 0), optOutWa: !!data.optOutWa
        };
        if (data.id) {
          const s = db.santri.find(function (x) { return x.id === data.id; });
          if (s) Object.assign(s, payloadSantri);
        } else {
          db.santri.push(Object.assign({ id: 'SNT-' + Date.now(), aktif: true }, payloadSantri));
        }
        saveDemoDb(db);
        return finish({ success: true, message: data.id ? 'Data santri diperbarui.' : 'Santri baru ditambahkan.' });
      }

      case 'santri.toggleActive': {
        const s = db.santri.find(function (x) { return x.id === data.id; });
        if (!s) return finish({ success: false, message: 'Santri tidak ditemukan.' });
        s.aktif = !!data.aktif;
        saveDemoDb(db);
        return finish({ success: true, message: 'Status ' + s.nama + ' diubah menjadi ' + (s.aktif ? 'Aktif' : 'Nonaktif') + '.' });
      }

      case 'settings.save': {
        if (data.nominalKas !== undefined && Number(data.nominalKas) <= 0) return finish({ success: false, message: 'Nominal kas harus lebih dari Rp 0.' });
        Object.assign(db.settings, data);
        saveDemoDb(db);
        return finish({ success: true, message: 'Pengaturan berhasil disimpan.' });
      }

      case 'settings.changePin': {
        const p = String(data.pinBaru || '').trim();
        if (!/^\d{6}$/.test(p)) return finish({ success: false, message: 'PIN baru wajib 6 digit angka.' });
        if (data.targetRole === 'staf') db.pins.staf = p; else db.pins.admin = p;
        saveDemoDb(db);
        return finish({ success: true, message: 'PIN ' + (data.targetRole === 'staf' ? 'Staf' : 'Admin') + ' diperbarui.' });
      }

      case 'settings.saveSecrets': {
        const t = String((data && data.FONNTE_TOKEN) || '').trim();
        if (t === '__HAPUS__') db.secretsInfo = { fonnteAda: false, fonnteMasked: '' };
        else if (t) db.secretsInfo = { fonnteAda: true, fonnteMasked: t.length <= 8 ? '••••••' : t.slice(0, 4) + '••••••' + t.slice(-3) };
        saveDemoDb(db);
        return finish({ success: true, message: 'Status token Fonnte diperbarui (Mode Demo).', data: db.secretsInfo });
      }

      case 'migrasi.dryRun':
      case 'migrasi.execute': {
        if (!String(data.sourceSpreadsheet || '').trim()) return finish({ success: false, message: 'Masukkan ID atau URL Spreadsheet lama.' });
        const isDry = action === 'migrasi.dryRun';
        if (!isDry && !db.santri.some(function (x) { return x.id === 'SNT-MIG-01'; })) {
          db.santri.push({ id: 'SNT-MIG-01', nama: 'Hafidz Ramadhan (Migrasi)', kelas: 'Kelas Sore', level: 'Juz 30 · Al-Fajr', noWa: '6281299887766', emailOrtu: 'hafidz.wali@email.com', namaOrtu: 'Bpk. Ramadhan', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true });
          saveDemoDb(db);
        }
        return finish({
          success: true,
          message: isDry ? 'Simulasi pindai selesai (Mode Demo): 1 santri baru siap diimpor.' : 'Sinkronisasi selesai (Mode Demo): 1 santri lama berhasil di-upsert!',
          data: {
            dryRun: isDry,
            sourceName: 'Spreadsheet_Ngaji_Versi_Lama (Simulasi Demo)',
            totalInserted: 1, totalUpdated: 2, totalSkipped: 6,
            sheets: [
              { sheet: 'Santri', found: 9, inserted: 1, updated: 2, skipped: 6 },
              { sheet: 'Episode', found: 4, inserted: 0, updated: 0, skipped: 4 },
              { sheet: 'Absensi', found: 24, inserted: 0, updated: 0, skipped: 24 },
              { sheet: 'Tagihan', found: 8, inserted: 0, updated: 0, skipped: 8 }
            ]
          }
        });
      }

      default:
        return finish({ success: false, message: 'Action tidak dikenal: ' + action });
    }
  }

  // ==========================================================================
  // FETCH GAS REST API + IN-FLIGHT DEDUP (SCALE TURBO 4.1)
  // ==========================================================================
  async function postGasRaw(action, data, opts) {
    opts = opts || {};
    const url = getGasUrl();
    const session = getSession();
    const isWrite = !!opts.isWrite;
    const reqId = isWrite ? (opts.reqId || makeReqId()) : '';
    const timeoutMs = isWrite ? 60000 : 25000;
    const maxAttempts = isWrite ? 1 : 2;
    const t0 = Date.now();

    if (isWrite) { perf.syncing++; notifyPerf(); }

    try {
      let lastErr = null;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
        try {
          const res = await fetch(url, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: action, token: session ? session.token : '', reqId: reqId, data: data || {} }),
            signal: ctrl.signal
          });
          clearTimeout(timer);
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const json = await res.json();
          const totalMs = Date.now() - t0;
          perf.lastMs = json.ms || totalMs;
          perf.lastNetMs = Math.max(0, totalMs - (json.ms || 0));
          perf.lastSource = (json.cached ? 'Cache Server · ' : 'Server · ') + totalMs + 'ms';
          if (json && json.code === 'UNAUTHORIZED') clearSession();
          return json;
        } catch (err) {
          clearTimeout(timer);
          lastErr = err;
          if (attempt < maxAttempts) await new Promise(function (r) { setTimeout(r, 700 * attempt); });
        }
      }
      return {
        success: false,
        message: (lastErr && lastErr.name === 'AbortError')
          ? 'Koneksi timeout. Periksa jaringan lalu coba lagi.'
          : 'Gagal terhubung ke server GAS: ' + (lastErr ? lastErr.message : 'Jaringan terputus')
      };
    } finally {
      if (isWrite) perf.syncing = Math.max(0, perf.syncing - 1);
      notifyPerf();
    }
  }

  async function request(action, data, opts) {
    opts = opts || {};
    if (isDemoMode()) return runDemoAction(action, data || {}, getSession());

    const isRead = /^(bootstrap|kwitansi\.verify|rapor\.verify|migrasi\.dryRun)$/i.test(action) && !opts.isWrite;
    if (!isRead) {
      _writeEpoch++;
      return postGasRaw(action, data, opts);
    }
    const key = _writeEpoch + '|' + action + '|' + JSON.stringify(data || {});
    if (_inflight[key]) return _inflight[key];
    const p = postGasRaw(action, data, opts);
    _inflight[key] = p;
    p.then(function () { delete _inflight[key]; }, function () { delete _inflight[key]; });
    return p;
  }

  function getSession() {
    try { const raw = localStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function saveSession(token, user) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ token: token, user: user })); } catch (e) {}
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function getCachedBootstrap() {
    try { const raw = localStorage.getItem(CACHE_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function saveCachedBootstrap(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), hash: quickHash(data), data: data })); } catch (e) {}
  }
  function resetDemo() {
    localStorage.removeItem(DEMO_KEY);
    return loadDemoDb();
  }

  window.NT_API = {
    perf: perf,
    onPerfChange: onPerfChange,
    isDemoMode: isDemoMode,
    request: request,
    getSession: getSession,
    saveSession: saveSession,
    clearSession: clearSession,
    getCachedBootstrap: getCachedBootstrap,
    saveCachedBootstrap: saveCachedBootstrap,
    quickHash: quickHash,
    hitungPotongan: hitungPotongan,
    resetDemo: resetDemo,
    escapeHtml: escapeHtml,
    formatRupiah: formatRupiah,
    formatTanggalId: formatTanggalId,
    formatPeriodeId: formatPeriodeId,
    todayIso: todayIso,
    currentPeriode: currentPeriode,
    initials: initials,
    normalizeWa62: normalizeWa62,
    validateWa62: validateWa62
  };
})();
