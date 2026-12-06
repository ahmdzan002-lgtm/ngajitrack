/**
 * ============================================================================
 * NGAJITRACK — SEMUA RENDERER LAYAR & MODAL (STITCH + QR + RAPOR + MIGRASI)
 * ============================================================================
 */
(function () {
  const esc = function (s) { return window.NT_API.escapeHtml(s); };
  const rp = function (n) { return window.NT_API.formatRupiah(n); };
  const tgl = function (s, d) { return window.NT_API.formatTanggalId(s, d); };
  const per = function (ym) { return window.NT_API.formatPeriodeId(ym); };
  const ini = function (n) { return window.NT_API.initials(n); };

  /**
   * Generator Visual Matrix Verification Code SVG (mandiri, 0 KB CDN, tajam saat print PDF)
   */
  function renderQrVisualSvg(seedText) {
    const size = 21;
    let hash = 2166136261;
    const str = String(seedText || 'NGAJITRACK');
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    function finder(r, c) {
      function inBox(ro, co) {
        const dr = r - ro, dc = c - co;
        if (dr < 0 || dr > 6 || dc < 0 || dc > 6) return null;
        if (dr === 0 || dr === 6 || dc === 0 || dc === 6) return true;
        if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) return true;
        return false;
      }
      const a = inBox(0, 0); if (a !== null) return a;
      const b = inBox(0, size - 7); if (b !== null) return b;
      const d = inBox(size - 7, 0); if (d !== null) return d;
      return null;
    }
    let rects = '';
    let st = hash >>> 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const f = finder(r, c);
        let dark = false;
        if (f !== null) {
          dark = f;
        } else if ((r === 7 && c < 8) || (c === 7 && r < 8) || (r === 7 && c >= size - 8) || (c === size - 8 && r < 8) || (r === size - 8 && c < 8) || (c === 7 && r >= size - 8)) {
          dark = false;
        } else {
          st = (Math.imul(st, 1664525) + 1013904223 + r * 31 + c * 17) >>> 0;
          dark = (st & 1) === 1;
        }
        if (dark) rects += '<rect x="' + (c * 5 + 8) + '" y="' + (r * 5 + 8) + '" width="4.5" height="4.5" rx="0.8" fill="#1e1b4b"/>';
      }
    }
    return '<svg width="121" height="121" viewBox="0 0 121 121" style="background:#fff;border-radius:12px;border:1px solid #e2d8f8;padding:4px;" aria-label="Kode Verifikasi Digital">' + rects + '</svg>';
  }

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['admin', 'staf'] },
    { id: 'absensi', label: 'Absensi', icon: 'absensi', roles: ['admin', 'staf'] },
    { id: 'jurnal', label: 'Jurnal', icon: 'jurnal', roles: ['admin', 'staf'] },
    { id: 'kelas', label: 'Kelas', icon: 'kelas', roles: ['admin'] },
    { id: 'penilaian', label: 'Penilaian', icon: 'penilaian', roles: ['admin'] },
    { id: 'tagihan', label: 'Tagihan Kas', icon: 'tagihan', roles: ['admin'] },
    { id: 'rekap', label: 'Rekap', icon: 'rekap', roles: ['admin'] },
    { id: 'pengaturan', label: 'Pengaturan', icon: 'pengaturan', roles: ['admin'], bottom: true }
  ];

  function countUnpaidBills(state) {
    const ym = state.ui.tagihanPeriode || window.NT_API.currentPeriode();
    return (state.data.tagihan || []).filter(function (t) {
      return t.periode === ym && t.status !== 'Lunas';
    }).length;
  }

  function renderNavItemsHtml(state, closeOnClick) {
    const role = state.user ? state.user.role : 'staf';
    const unpaid = countUnpaidBills(state);
    return NAV_ITEMS.filter(function (it) {
      return it.roles.indexOf(role) !== -1;
    }).map(function (it) {
      const active = state.route === it.id ? ' active' : '';
      const bottom = it.bottom ? ' nav-bottom' : '';
      const badge = (it.id === 'tagihan' && unpaid > 0) ? '<span class="nav-badge">' + unpaid + '</span>' : '';
      return '<button type="button" class="nav-item' + active + bottom + '" data-nav="' + it.id + '"' + (closeOnClick ? ' data-close-drawer="1"' : '') + '>'
        + '<span class="nav-item-left">' + window.icon(it.icon) + '<span>' + it.label + '</span></span>'
        + badge + '</button>';
    }).join('');
  }

  function renderSidebar(state) {
    const roleLabel = state.user && state.user.role === 'admin' ? 'Guru Ngaji' : 'Staf / Asisten';
    const namaApp = (state.data && state.data.settings && state.data.settings.namaLembaga) || 'NgajiTrack';
    return '<div class="brand">'
      + '<div class="brand-icon">' + window.icon('book') + '</div>'
      + '<div><div class="brand-name">' + esc(namaApp) + '</div><div class="brand-role">' + esc(roleLabel) + '</div></div>'
      + '</div><nav class="nav-list">' + renderNavItemsHtml(state, false) + '</nav>';
  }

  function renderMobileDrawer(state) {
    return '<div class="drawer-panel">'
      + '<div class="brand" style="justify-content:space-between;">'
      + '<div style="display:flex;align-items:center;gap:12px;"><div class="brand-icon">' + window.icon('book') + '</div>'
      + '<div><div class="brand-name">NgajiTrack</div><div class="brand-role">' + esc(state.user ? state.user.nama : '') + '</div></div></div>'
      + '<button type="button" class="icon-btn" style="background:rgba(255,255,255,0.16);color:#fff;border-color:transparent;" data-action="close-drawer" aria-label="Tutup">' + window.icon('close') + '</button>'
      + '</div><nav class="nav-list">' + renderNavItemsHtml(state, true) + '</nav></div>';
  }

  function renderBottomNav(state) {
    const role = state.user ? state.user.role : 'staf';
    const unpaid = countUnpaidBills(state);
    const items = role === 'admin'
      ? [
          { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
          { id: 'absensi', label: 'Absensi', icon: 'absensi' },
          { id: 'jurnal', label: 'Jurnal', icon: 'jurnal' },
          { id: 'tagihan', label: 'Tagihan', icon: 'tagihan', badge: unpaid },
          { id: 'drawer', label: 'Lainnya', icon: 'menu' }
        ]
      : [
          { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
          { id: 'absensi', label: 'Absensi', icon: 'absensi' },
          { id: 'jurnal', label: 'Jurnal', icon: 'jurnal' }
        ];
    return items.map(function (it) {
      const isAct = state.route === it.id ? ' active' : '';
      const attr = it.id === 'drawer' ? 'data-action="open-drawer"' : ('data-nav="' + it.id + '"');
      return '<button type="button" class="bnav-item' + isAct + '" ' + attr + '>'
        + window.icon(it.icon) + '<span>' + it.label + '</span>'
        + (it.badge ? '<span class="bnav-badge">' + it.badge + '</span>' : '')
        + '</button>';
    }).join('');
  }

  function renderTopbar(state) {
    const titles = {
      dashboard: "Assalamu'alaikum, " + ((state.user && state.user.nama) || 'Ustadz'),
      absensi: 'Absen Cepat',
      jurnal: 'Jurnal & Laporan Harian',
      kelas: 'Kelas Berepisode',
      penilaian: 'Penilaian Cepat',
      tagihan: 'Tagihan Kas',
      rekap: 'Rekap Bulanan & Rapor',
      pengaturan: 'Pengaturan'
    };
    const subBadge = state.route === 'absensi'
      ? '<span class="pill-badge">' + esc(state.data.settings.namaKelasDefault || 'Kelas Sore') + '</span>'
      : (state.route === 'pengaturan' ? '<span class="pill-badge">ADMIN</span>' : '');
    const isDark = document.documentElement.classList.contains('dark');
    const pf = window.NT_API.perf;
    const syncText = pf.syncing > 0 ? 'Menyimpan...' : ('⚡ ' + (pf.lastSource || 'Instan'));

    return '<div class="topbar-left">'
      + '<button type="button" class="icon-btn mobile-only" data-action="open-drawer" aria-label="Buka menu">' + window.icon('menu') + '</button>'
      + '<h1 class="topbar-title">' + esc(titles[state.route] || 'NgajiTrack') + '</h1>'
      + subBadge
      + '</div>'
      + '<div class="topbar-right">'
      + '<span id="perf-pill" class="pill-badge pill-date-desktop" title="Telemetri Kecepatan Respon">' + esc(syncText) + '</span>'
      + '<span class="pill-badge pill-date-desktop">' + esc(tgl(state.data.today || window.NT_API.todayIso(), true)) + '</span>'
      + (state.installPrompt ? '<button type="button" class="btn btn-soft btn-sm btn-pill" data-action="install-pwa">' + window.icon('install', 'ic-sm') + '<span>Pasang App</span></button>' : '')
      + '<button type="button" class="icon-btn" data-action="toggle-theme" aria-label="Mode Gelap / Terang">' + window.icon(isDark ? 'sun' : 'moon') + '</button>'
      + '<button type="button" class="icon-btn" data-action="open-profile" aria-label="Profil dan Keluar">' + window.icon('user') + '</button>'
      + '</div>';
  }

  // ==========================================================================
  // 1. LOGIN PIN
  // ==========================================================================
  function renderLogin(demoMode, errorMsg) {
    let inputs = '';
    for (let i = 0; i < 6; i++) {
      inputs += '<input type="password" inputmode="numeric" maxlength="1" class="pin-input" data-pin-idx="' + i + '" aria-label="PIN digit ' + (i + 1) + '" autocomplete="off">';
    }
    return '<main class="login-card">'
      + '<div class="login-logo" aria-label="Logo NgajiTrack">' + window.icon('book', 'ic-lg') + '</div>'
      + '<h1 class="login-title">NgajiTrack</h1>'
      + '<p class="login-sub">Masukkan 6 Digit PIN Pengajar atau Staf</p>'
      + (errorMsg ? '<div class="login-error" role="alert">' + esc(errorMsg) + '</div>' : '')
      + '<form id="pin-form" novalidate>'
      + '<div class="pin-grid" role="group" aria-label="PIN 6 Digit">' + inputs + '</div>'
      + '<label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-muted);margin:-10px 0 18px;cursor:pointer;">'
      + '<input type="checkbox" id="toggle-pin-vis" style="width:16px;height:16px;accent-color:var(--primary);">'
      + '<span>Tampilkan angka PIN</span></label>'
      + '<button type="button" id="btn-login-pin" class="btn btn-primary" style="width:100%;margin-bottom:14px;">Masuk</button>'
      + '</form>'
      + '<button type="button" class="btn btn-sm" style="background:transparent;color:var(--primary);" data-action="lupa-pin">Lupa PIN?</button>'
      + (demoMode
        ? '<div class="demo-hint">'
          + '<strong>Mode Demo Lokal Aktif</strong> (GAS_URL belum diisi di <code>js/config.js</code>).<br>'
          + 'PIN Admin: <strong>123456</strong> &middot; PIN Staf: <strong>654321</strong>'
          + '<div class="demo-quick-btns">'
          + '<button type="button" class="btn btn-soft btn-sm" style="flex:1;" data-action="demo-fill" data-pin="123456">Masuk Admin</button>'
          + '<button type="button" class="btn btn-outline btn-sm" style="flex:1;" data-action="demo-fill" data-pin="654321">Masuk Staf</button>'
          + '</div></div>'
        : '')
      + '</main>';
  }

  // ==========================================================================
  // 2. DASHBOARD
  // ==========================================================================
  function renderDashboard(state) {
    const d = state.data;
    const today = d.today || window.NT_API.todayIso();
    const ym = today.slice(0, 7);
    const santriAktif = d.santri.filter(function (s) { return s.aktif; });
    const santriMap = {};
    d.santri.forEach(function (s) { santriMap[s.id] = s; });

    const billsMonth = d.tagihan.filter(function (t) { return t.periode === ym; });
    const totalTagihan = billsMonth.reduce(function (a, b) { return a + Number(b.jumlah || 0); }, 0);
    const sudahDibayar = billsMonth.filter(function (t) { return t.status === 'Lunas'; }).reduce(function (a, b) { return a + Number(b.jumlah || 0); }, 0);
    const menunggak = totalTagihan - sudahDibayar;

    const absToday = d.absensi.filter(function (a) { return a.tanggal === today; });
    const hadirCount = absToday.filter(function (a) { return a.status === 'H'; }).length;
    const totalSantri = santriAktif.length;
    const pctHadir = totalSantri ? Math.round((hadirCount / totalSantri) * 100) : 0;

    const reminders = billsMonth.filter(function (t) { return t.status !== 'Lunas'; }).slice(0, 5);
    const activeEps = d.episodes.filter(function (e) { return e.status === 'Berjalan'; });
    const shownEps = activeEps.length ? activeEps.slice(0, 2) : d.episodes.slice(0, 2);
    const isAdmin = state.user.role === 'admin';

    const emptySeedBanner = (isAdmin && d.santri.length === 0)
      ? '<section class="card card-highlight" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">'
        + '<div><h2 class="card-title" style="margin-bottom:4px;">Database Masih Kosong</h2>'
        + '<p style="color:var(--text-muted);font-size:13px;">Klik tombol di samping untuk langsung mengisi 8 santri contoh, 4 episode, absensi, jurnal, nilai, &amp; tagihan kas ke Google Sheets Anda.</p></div>'
        + '<button type="button" class="btn btn-primary btn-pill" data-action="seed-sample-data">' + window.icon('plus', 'ic-sm') + '<span>Isi Contoh Data Sekarang</span></button>'
        + '</section>'
      : '';

    return emptySeedBanner
      + (isAdmin
      ? '<section class="grid-3" aria-label="Ringkasan Keuangan">'
        + '<div class="card metric-card"><div class="metric-top"><span class="metric-label">Total Tagihan (' + esc(per(ym)) + ')</span><div class="metric-icon mi-purple">' + window.icon('receipt') + '</div></div><div class="metric-value">' + esc(rp(totalTagihan)) + '</div></div>'
        + '<div class="card metric-card"><div class="metric-top"><span class="metric-label">Sudah Dibayar</span><div class="metric-icon mi-green">' + window.icon('checkBox') + '</div></div><div class="metric-value">' + esc(rp(sudahDibayar)) + '</div></div>'
        + '<div class="card metric-card card-highlight"><div class="metric-top"><span class="metric-label" style="color:var(--primary);">Belum Lunas / Menunggak</span><div class="metric-icon mi-warn">' + window.icon('warning') + '</div></div><div class="metric-value" style="color:var(--primary-dark);">' + esc(rp(menunggak)) + '</div></div>'
        + '</section>'
      : '')
      + '<section class="card attendance-banner">'
      + '<div><div class="metric-label" style="margin-bottom:4px;">Kehadiran Hari Ini</div>'
      + '<div class="att-big"><span>' + hadirCount + ' / ' + totalSantri + ' hadir</span><span class="pill-badge">' + pctHadir + '% Hadir</span></div></div>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;">'
      + '<button type="button" class="btn btn-primary btn-pill" data-nav="absensi">Isi Absen</button>'
      + '<button type="button" class="btn btn-soft btn-pill" data-nav="jurnal">Tulis Jurnal</button>'
      + '</div></section>'
      + '<section class="grid-2">'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Pengingat Hari Ini</h2><span class="pill-badge">' + reminders.length + ' Santri</span></div>'
      + (reminders.length
        ? '<div class="list-stack">' + reminders.map(function (t) {
            const s = santriMap[t.santriId] || { nama: 'Santri' };
            const sub = t.status === 'Menunggak' ? ('Menunggak · Jatuh tempo ' + tgl(t.jatuhTempo)) : ('Tagihan jatuh tempo ' + tgl(t.jatuhTempo));
            return '<div class="list-row"><div><div style="font-weight:700;">' + esc(s.nama) + '</div><div style="font-size:12.5px;color:var(--text-muted);">' + esc(sub) + ' · ' + esc(rp(t.jumlah)) + '</div></div>'
              + (isAdmin ? '<button type="button" class="btn btn-soft btn-sm btn-pill" data-action="open-reminder" data-tagihan-id="' + esc(t.id) + '">Kirim</button>' : '<span class="status-badge st-belum">' + esc(t.status) + '</span>')
              + '</div>';
          }).join('') + '</div>'
        : '<p style="color:var(--text-muted);">Alhamdulillah, tidak ada tagihan tertunggak bulan ini.</p>')
      + '</div>'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Lanjutkan Kelas</h2><span class="pill-badge">' + shownEps.length + ' Episode</span></div>'
      + (shownEps.length
        ? shownEps.map(function (ep) {
            const doneCount = d.progres.filter(function (p) { return p.episodeId === ep.id && p.selesai; }).length;
            const pct = totalSantri ? Math.round((doneCount / totalSantri) * 100) : 0;
            return '<div class="episode-mini-card">'
              + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">'
              + '<div><div style="font-size:11.5px;font-weight:700;color:var(--primary);text-transform:uppercase;">' + esc(ep.kode) + ' · ' + esc(ep.status) + '</div><div style="font-weight:700;font-size:15px;">' + esc(ep.judul) + '</div></div>'
              + (isAdmin ? '<button type="button" class="btn btn-primary btn-sm btn-pill" data-action="open-episode" data-ep-id="' + esc(ep.id) + '">Buka</button>' : '')
              + '</div>'
              + '<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:6px;"><span>Progres Kelas (' + doneCount + '/' + totalSantri + ' santri)</span><strong style="color:var(--primary);">' + pct + '%</strong></div>'
              + '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%;"></div></div></div>';
          }).join('')
        : '<p style="color:var(--text-muted);">Belum ada episode kelas.</p>')
      + '</div></section>';
  }

  // ==========================================================================
  // 3. ABSEN CEPAT
  // ==========================================================================
  function renderAbsensi(state) {
    const tanggal = state.ui.absenTanggal || window.NT_API.todayIso();
    const santriAktif = state.data.santri.filter(function (s) { return s.aktif; });
    const draft = state.ui.absenDraft || {};
    let cH = 0, cI = 0, cA = 0;
    santriAktif.forEach(function (s) {
      const st = draft[s.id] || 'H';
      if (st === 'H') cH++; else if (st === 'I') cI++; else cA++;
    });

    return '<div class="card toolbar">'
      + '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><label for="absen-tanggal" style="font-weight:700;">Tanggal</label><input type="date" id="absen-tanggal" class="input" style="width:auto;" value="' + esc(tanggal) + '"></div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;"><span class="status-badge st-berjalan">Hadir ' + cH + '</span><span class="status-badge st-belum">Izin ' + cI + '</span><span class="status-badge st-menunggak">Alpa ' + cA + '</span></div>'
      + '</div>'
      + '<div class="card"><div class="card-header"><span style="font-weight:700;">Daftar Santri (' + santriAktif.length + ')</span><span style="font-size:12.5px;font-weight:600;color:var(--primary);">Status Kehadiran (1 Tap Instan)</span></div>'
      + (santriAktif.length
        ? '<div class="list-stack">' + santriAktif.map(function (s) {
            const st = draft[s.id] || 'H';
            return '<div class="list-row"><div style="display:flex;align-items:center;gap:12px;min-width:0;"><div class="avatar">' + esc(ini(s.nama)) + '</div><div style="min-width:0;"><div style="font-weight:700;">' + esc(s.nama) + '</div><div style="font-size:12.5px;color:var(--text-muted);">' + esc(s.level || s.kelas) + '</div></div></div>'
              + '<div class="hia-group" role="group" aria-label="Kehadiran ' + esc(s.nama) + '">'
              + '<button type="button" class="hia-btn' + (st === 'H' ? ' active-H' : '') + '" data-absen-sid="' + esc(s.id) + '" data-absen-st="H">H</button>'
              + '<button type="button" class="hia-btn' + (st === 'I' ? ' active-I' : '') + '" data-absen-sid="' + esc(s.id) + '" data-absen-st="I">I</button>'
              + '<button type="button" class="hia-btn' + (st === 'A' ? ' active-A' : '') + '" data-absen-sid="' + esc(s.id) + '" data-absen-st="A">A</button>'
              + '</div></div>';
          }).join('') + '</div>'
        : '<p style="color:var(--text-muted);">Belum ada santri aktif.</p>')
      + '</div>'
      + '<div class="card toolbar">'
      + '<button type="button" class="btn btn-soft" data-action="absen-all-hadir">Tandai Semua Hadir</button>'
      + '<button type="button" class="btn btn-primary" data-action="absen-save">' + window.icon('save', 'ic-sm') + '<span>Simpan Absensi</span></button>'
      + '</div>';
  }

  // ==========================================================================
  // 4. JURNAL & LAPORAN HARIAN
  // ==========================================================================
  function buildWaJournalText(form, state) {
    const abs = state.data.absensi.filter(function (a) { return a.tanggal === form.tanggal; });
    const h = abs.filter(function (a) { return a.status === 'H'; }).length;
    const i = abs.filter(function (a) { return a.status === 'I'; }).length;
    const a = abs.filter(function (a) { return a.status === 'A'; }).length;
    const absNote = abs.length ? (h + ' hadir, ' + i + ' izin, ' + a + ' alpa') : 'Absensi belum diisi';
    const ep = state.data.episodes.find(function (e) { return e.id === form.episodeId; });
    const epTxt = ep ? (ep.kode + ' - ' + ep.judul) : (form.episodeJudul || '-');
    return '*LAPORAN HARIAN ' + (state.data.settings.namaLembaga || 'NGAJITRACK').toUpperCase() + '*\n'
      + 'Tanggal: ' + tgl(form.tanggal) + '\n'
      + 'Sesi: ' + (form.sesi || 'Sesi Sore 1 (15:30 - 16:45)') + '\n'
      + 'Episode: ' + epTxt + '\n'
      + 'Materi: ' + (form.materi || '(Belum diisi)') + '\n'
      + 'Kehadiran: ' + absNote
      + (form.catatan ? ('\nCatatan: ' + form.catatan) : '');
  }

  function renderJurnal(state) {
    const f = state.ui.jurnalForm;
    const waText = buildWaJournalText(f, state);
    const isAdmin = state.user.role === 'admin';
    return '<div class="grid-split">'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Input Jurnal Mengajar</h2></div>'
      + '<div class="field"><label for="jrn-tanggal">Tanggal</label><input id="jrn-tanggal" type="date" class="input" data-jrn-field="tanggal" value="' + esc(f.tanggal) + '"></div>'
      + '<div class="field"><label for="jrn-sesi">Sesi</label><select id="jrn-sesi" class="select" data-jrn-field="sesi">'
      + ['Sesi Sore 1 (15:30 - 16:45)', 'Sesi Sore 2 (16:45 - 17:45)', 'Sesi Maghrib (18:15 - 19:30)', 'Sesi Pagi (08:00 - 09:30)'].map(function (s) {
          return '<option value="' + esc(s) + '"' + (f.sesi === s ? ' selected' : '') + '>' + esc(s) + '</option>';
        }).join('')
      + '</select></div>'
      + '<div class="field"><label for="jrn-episode">Episode yang Diajarkan</label><select id="jrn-episode" class="select" data-jrn-field="episodeId">'
      + '<option value="">-- Pilih episode / jilid --</option>'
      + state.data.episodes.map(function (ep) {
          return '<option value="' + esc(ep.id) + '"' + (f.episodeId === ep.id ? ' selected' : '') + '>' + esc(ep.kode + ': ' + ep.judul) + '</option>';
        }).join('')
      + '</select></div>'
      + '<div class="field"><label for="jrn-materi">Materi yang Diajarkan</label><textarea id="jrn-materi" class="textarea" data-jrn-field="materi" placeholder="Tulis ringkasan materi hari ini...">' + esc(f.materi) + '</textarea></div>'
      + '<div class="field"><label for="jrn-catatan">Catatan Khusus</label><textarea id="jrn-catatan" class="textarea" style="min-height:76px;" data-jrn-field="catatan" placeholder="Catatan perkembangan santri atau kendala...">' + esc(f.catatan) + '</textarea></div>'
      + '</div>'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Pratinjau Laporan WA</h2><span class="pill-badge">TEXT</span></div>'
      + '<div id="jrn-wa-preview" class="wa-preview">' + esc(waText) + '</div>'
      + '<div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">'
      + '<button type="button" class="btn btn-soft btn-pill" style="flex:1;" data-action="copy-jurnal-wa">' + window.icon('copy', 'ic-sm') + '<span>Salin untuk WA</span></button>'
      + '<button type="button" class="btn btn-primary btn-pill" style="flex:1;" data-action="save-jurnal">' + window.icon('save', 'ic-sm') + '<span>Simpan Jurnal</span></button>'
      + '</div></div></div>'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Riwayat Jurnal Terbaru</h2><span class="pill-badge">' + state.data.jurnal.length + ' Catatan</span></div>'
      + (state.data.jurnal.length
        ? '<div class="list-stack">' + state.data.jurnal.slice(0, 8).map(function (j) {
            return '<div class="list-row" style="align-items:flex-start;">'
              + '<div style="flex:1;"><div style="font-weight:700;">' + esc(tgl(j.tanggal)) + ' · <span style="color:var(--primary);">' + esc(j.episodeJudul || j.sesi) + '</span></div>'
              + '<div style="margin-top:4px;">' + esc(j.materi) + '</div>'
              + (j.catatan ? '<div style="font-size:12.5px;color:var(--text-muted);margin-top:3px;">Catatan: ' + esc(j.catatan) + '</div>' : '') + '</div>'
              + '<div style="display:flex;gap:8px;flex-shrink:0;">'
              + '<button type="button" class="btn btn-soft btn-sm" data-action="copy-text" data-copy="' + esc(j.teksWa || j.materi) + '">Salin WA</button>'
              + (isAdmin ? '<button type="button" class="btn btn-danger-soft btn-sm" data-action="delete-jurnal" data-id="' + esc(j.id) + '" aria-label="Hapus">' + window.icon('trash', 'ic-sm') + '</button>' : '')
              + '</div></div>';
          }).join('') + '</div>'
        : '<p style="color:var(--text-muted);">Belum ada riwayat jurnal.</p>')
      + '</div>';
  }

  // ==========================================================================
  // 5. KELAS BEREPISODE
  // ==========================================================================
  function renderKelas(state) {
    const q = (state.ui.kelasSearch || '').toLowerCase();
    const eps = state.data.episodes.filter(function (e) {
      return !q || e.judul.toLowerCase().indexOf(q) !== -1 || e.kode.toLowerCase().indexOf(q) !== -1;
    });
    const santriAktif = state.data.santri.filter(function (s) { return s.aktif; });
    const selectedId = state.ui.selectedEpisodeId || (eps[0] ? eps[0].id : '');
    const selectedEp = state.data.episodes.find(function (e) { return e.id === selectedId; }) || eps[0];

    const doneSet = {};
    if (selectedEp) {
      if (state.ui.episodeChecklistDraft && state.ui.episodeChecklistDraft.episodeId === selectedEp.id) {
        state.ui.episodeChecklistDraft.ids.forEach(function (id) { doneSet[id] = true; });
      } else {
        state.data.progres.forEach(function (p) { if (p.episodeId === selectedEp.id && p.selesai) doneSet[p.santriId] = true; });
      }
    }
    const doneCount = Object.keys(doneSet).length;
    const isLocked = selectedEp && selectedEp.status === 'Terkunci';

    return '<div class="grid-kelas">'
      + '<div><div class="search-wrap" style="max-width:none;margin-bottom:14px;">' + window.icon('search', 'ic-sm') + '<input type="search" id="kelas-search" class="input" placeholder="Cari episode..." value="' + esc(state.ui.kelasSearch || '') + '"></div>'
      + '<div id="kelas-ep-list">' + eps.map(function (ep) {
          const epDone = state.data.progres.filter(function (p) { return p.episodeId === ep.id && p.selesai; }).length;
          const stCls = ep.status === 'Selesai' ? 'st-selesai' : (ep.status === 'Berjalan' ? 'st-berjalan' : 'st-terkunci');
          return '<button type="button" class="ep-item' + ((selectedEp && selectedEp.id === ep.id) ? ' selected' : '') + (ep.status === 'Terkunci' ? ' locked' : '') + '" data-action="select-episode" data-ep-id="' + esc(ep.id) + '">'
            + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;"><span style="font-weight:700;font-size:15px;">' + esc(ep.kode + ': ' + ep.judul) + '</span><span class="status-badge ' + stCls + '">' + (ep.status === 'Terkunci' ? window.icon('lock', 'ic-sm') : '') + esc(ep.status) + '</span></div>'
            + '<div style="font-size:12.5px;color:' + (ep.status === 'Berjalan' ? 'var(--primary)' : 'var(--text-muted)') + ';">' + (ep.status === 'Terkunci' ? 'Selesaikan episode prasyarat dahulu' : (epDone + '/' + santriAktif.length + ' santri tuntas')) + '</div></button>';
        }).join('') + '</div></div>'
      + (selectedEp
        ? '<div style="display:flex;flex-direction:column;gap:18px;">'
          + '<div class="card"><div class="card-header"><h2 class="font-display" style="font-size:22px;">' + esc(selectedEp.kode + ': ' + selectedEp.judul) + '</h2><span class="status-badge ' + (selectedEp.status === 'Selesai' ? 'st-selesai' : (selectedEp.status === 'Berjalan' ? 'st-berjalan' : 'st-terkunci')) + '">' + esc(selectedEp.status) + '</span></div><p style="color:var(--text-muted);">' + esc(selectedEp.deskripsi || 'Tidak ada deskripsi.') + '</p></div>'
          + '<div class="card"><div class="card-header"><h3 class="card-title">Materi Terkait</h3></div>'
          + ((selectedEp.materi && selectedEp.materi.length)
            ? '<div class="list-stack">' + selectedEp.materi.map(function (m) {
                const ic = m.tipe === 'Audio' ? 'audio' : (m.tipe === 'Link' ? 'link' : 'file');
                const lbl = m.tipe === 'Audio' ? 'Putar' : (m.tipe === 'Link' ? 'Kunjungi' : 'Buka');
                return '<div class="list-row"><div style="display:flex;align-items:center;gap:12px;"><div class="metric-icon mi-purple">' + window.icon(ic) + '</div><div><div style="font-weight:700;">' + esc(m.judul) + '</div><div style="font-size:12px;color:var(--text-muted);">' + esc(m.info || m.tipe) + '</div></div></div><a class="btn btn-outline btn-sm btn-pill" href="' + esc(m.url || '#') + '" target="_blank" rel="noopener">' + lbl + '</a></div>';
              }).join('') + '</div>'
            : '<p style="color:var(--text-muted);">Belum ada materi terlampir.</p>')
          + '</div>'
          + '<div class="card"><div class="card-header"><h3 class="card-title">Checklist Santri</h3><span class="pill-badge">' + doneCount + ' / ' + santriAktif.length + ' Selesai</span></div>'
          + (isLocked
            ? '<div class="demo-hint" style="margin-top:0;">Episode ini masih <strong>Terkunci</strong>. Selesaikan episode prasyarat sebelumnya agar checklist terbuka otomatis.</div>'
            : '<div class="list-stack">' + santriAktif.map(function (s) {
                const checked = !!doneSet[s.id];
                return '<label class="list-row" style="cursor:pointer;"><span style="display:flex;align-items:center;gap:12px;"><input type="checkbox" style="width:18px;height:18px;accent-color:var(--primary);" data-ep-check="' + esc(s.id) + '"' + (checked ? ' checked' : '') + '><span style="font-weight:600;">' + esc(s.nama) + '</span></span><span style="font-size:12.5px;font-weight:700;color:' + (checked ? 'var(--primary)' : 'var(--text-subtle)') + ';">' + (checked ? 'Tuntas' : 'Belum') + '</span></label>';
              }).join('') + '</div>'
              + '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;flex-wrap:wrap;"><button type="button" class="btn btn-soft btn-pill" data-action="save-ep-progress" data-complete="0">Simpan Checklist</button><button type="button" class="btn btn-primary btn-pill" data-action="save-ep-progress" data-complete="1">Tandai Episode Selesai</button></div>')
          + '</div></div>'
        : '<div class="card"><p style="color:var(--text-muted);">Pilih episode untuk melihat detail.</p></div>')
      + '</div>';
  }

  // ==========================================================================
  // 6. PENILAIAN CEPAT
  // ==========================================================================
  function renderPenilaian(state) {
    const f = state.ui.nilaiForm;
    const santriAktif = state.data.santri.filter(function (s) { return s.aktif; });
    const santriMap = {};
    state.data.santri.forEach(function (s) { santriMap[s.id] = s; });

    function scaleRow(field, current) {
      return '<div class="scale-grid">' + [1, 2, 3, 4, 5].map(function (v) {
        return '<button type="button" class="scale-btn' + (Number(current) === v ? ' active' : '') + '" data-nilai-scale="' + field + '" data-val="' + v + '">' + v + '</button>';
      }).join('') + '</div>';
    }

    return '<div class="grid-split">'
      + '<div class="card">'
      + '<div class="field"><label>Jenis Penilaian</label><div class="seg-toggle"><button type="button" class="seg-btn' + (f.jenis === 'Setoran' ? ' active' : '') + '" data-nilai-jenis="Setoran">Setoran</button><button type="button" class="seg-btn' + (f.jenis === 'Kuis' ? ' active' : '') + '" data-nilai-jenis="Kuis">Kuis</button></div></div>'
      + '<div class="field"><label for="nil-santri">Santri</label><select id="nil-santri" class="select" data-nilai-field="santriId"><option value="">Pilih santri</option>'
      + santriAktif.map(function (s) { return '<option value="' + esc(s.id) + '"' + (f.santriId === s.id ? ' selected' : '') + '>' + esc(s.nama + ' (' + (s.level || s.kelas) + ')') + '</option>'; }).join('')
      + '</select></div>'
      + (f.jenis === 'Setoran'
        ? '<div class="field"><label>Kelancaran Bacaan (1–5)</label>' + scaleRow('kelancaran', f.kelancaran) + '</div><div class="field"><label>Tajwid (1–5)</label>' + scaleRow('tajwid', f.tajwid) + '</div>'
        : '<div class="field"><label for="nil-kuis">Nilai Kuis (0 – 100)</label><input id="nil-kuis" type="number" min="0" max="100" class="input" data-nilai-field="nilaiKuis" placeholder="0 - 100" value="' + esc(f.nilaiKuis) + '"></div>')
      + '<div class="field"><label for="nil-catatan">Catatan</label><input id="nil-catatan" type="text" class="input" data-nilai-field="catatan" placeholder="Tulis catatan penilaian..." value="' + esc(f.catatan) + '"></div>'
      + '<div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;padding-top:16px;border-top:1px solid var(--border);"><button type="button" class="btn btn-outline btn-pill" data-action="reset-nilai">Batal</button><button type="button" class="btn btn-primary btn-pill" data-action="save-nilai">Simpan Nilai</button></div>'
      + '</div>'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Riwayat Penilaian Terbaru</h2><span class="pill-badge">' + state.data.nilai.length + ' Data</span></div>'
      + (state.data.nilai.length
        ? '<div class="list-stack">' + state.data.nilai.slice(0, 10).map(function (n) {
            const s = santriMap[n.santriId] || { nama: 'Santri' };
            const scoreBadge = n.jenis === 'Setoran'
              ? '<span class="status-badge st-berjalan">Lancar ' + n.kelancaran + '/5 · Tajwid ' + n.tajwid + '/5</span>'
              : '<span class="status-badge st-selesai">Kuis: ' + n.nilaiKuis + '</span>';
            return '<div class="list-row"><div><div style="font-weight:700;">' + esc(s.nama) + '</div><div style="font-size:12px;color:var(--text-muted);">' + esc(tgl(n.tanggal)) + (n.catatan ? (' · ' + esc(n.catatan)) : '') + '</div></div>' + scoreBadge + '</div>';
          }).join('') + '</div>'
        : '<p style="color:var(--text-muted);">Belum ada data penilaian.</p>')
      + '</div></div>';
  }

  // ==========================================================================
  // 7. TAGIHAN KAS (+ BEASISWA, BATAL AMAN, KWITANSI QR)
  // ==========================================================================
  function renderTagihanRowsHtml(state) {
    const ym = state.ui.tagihanPeriode || window.NT_API.currentPeriode();
    const filter = state.ui.tagihanFilter || 'Semua';
    const q = (state.ui.tagihanSearch || '').toLowerCase();
    const santriMap = {};
    state.data.santri.forEach(function (s) { santriMap[s.id] = s; });

    const filtered = state.data.tagihan.filter(function (t) {
      if (t.periode !== ym) return false;
      if (filter !== 'Semua' && t.status !== filter) return false;
      const s = santriMap[t.santriId] || { nama: '' };
      if (q && s.nama.toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    const selectedIds = state.ui.tagihanSelected || [];
    if (!filtered.length) {
      return '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:28px;">Tidak ada data tagihan yang cocok di bulan ' + esc(per(ym)) + '.</td></tr>';
    }

    return filtered.map(function (t) {
      const s = santriMap[t.santriId] || { nama: 'Santri' };
      const isPaid = t.status === 'Lunas';
      const stCls = isPaid ? 'st-lunas' : (t.status === 'Menunggak' ? 'st-menunggak' : 'st-belum');
      const checked = selectedIds.indexOf(t.id) !== -1;
      const potNote = Number(t.potongan || 0) > 0 ? ('<div style="font-size:11px;color:var(--success);">Potongan ' + esc(rp(t.potongan)) + '</div>') : '';
      return '<tr>'
        + '<td><input type="checkbox" data-tgh-check="' + esc(t.id) + '"' + (checked ? ' checked' : '') + ' aria-label="Pilih ' + esc(s.nama) + '"></td>'
        + '<td><strong>' + esc(s.nama) + '</strong></td>'
        + '<td>' + esc(rp(t.jumlah)) + potNote + '</td>'
        + '<td>' + esc(tgl(t.jatuhTempo)) + '</td>'
        + '<td><span class="status-badge ' + stCls + '">' + (t.status === 'Menunggak' ? window.icon('warning', 'ic-sm') : '') + esc(t.status) + '</span></td>'
        + '<td><div style="display:flex;gap:6px;flex-wrap:wrap;">'
        + (isPaid
          ? '<button type="button" class="btn btn-soft btn-sm btn-pill" data-action="open-kwitansi" data-tagihan-id="' + esc(t.id) + '">' + window.icon('qr', 'ic-sm') + '<span>Kwitansi</span></button>'
          : '<button type="button" class="btn btn-primary btn-sm btn-pill" data-action="mark-paid" data-tagihan-id="' + esc(t.id) + '">Tandai Lunas</button>')
        + '<button type="button" class="btn btn-outline btn-sm btn-pill" data-action="open-reminder" data-tagihan-id="' + esc(t.id) + '">Kirim ' + window.icon('chat', 'ic-sm') + '</button>'
        + (!isPaid ? '<button type="button" class="btn btn-danger-soft btn-sm" title="Batalkan tagihan" data-action="cancel-tagihan" data-tagihan-id="' + esc(t.id) + '">' + window.icon('trash', 'ic-sm') + '</button>' : '')
        + '</div></td></tr>';
    }).join('');
  }

  function renderTagihan(state) {
    const ym = state.ui.tagihanPeriode || window.NT_API.currentPeriode();
    const filter = state.ui.tagihanFilter || 'Semua';
    const allInMonth = state.data.tagihan.filter(function (t) { return t.periode === ym; });
    const total = allInMonth.reduce(function (a, b) { return a + Number(b.jumlah || 0); }, 0);
    const lunas = allInMonth.filter(function (t) { return t.status === 'Lunas'; }).reduce(function (a, b) { return a + Number(b.jumlah || 0); }, 0);
    const belum = total - lunas;
    const selectedIds = state.ui.tagihanSelected || [];

    return '<div class="toolbar">'
      + '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><label for="tgh-periode" style="font-weight:700;">Bulan:</label><input type="month" id="tgh-periode" class="input" style="width:auto;" value="' + esc(ym) + '"></div>'
      + '<button type="button" class="btn btn-primary btn-pill" data-action="generate-tagihan">' + window.icon('plus', 'ic-sm') + '<span>Terbitkan Tagihan Bulan Ini</span></button>'
      + '</div>'
      + '<div class="card" style="display:flex;gap:20px;flex-wrap:wrap;align-items:center;padding:16px 22px;">'
      + '<div>Total Tagihan: <strong>' + esc(rp(total)) + '</strong></div><div style="color:var(--border-strong);">|</div>'
      + '<div>Lunas: <strong style="color:var(--primary);">' + esc(rp(lunas)) + '</strong></div><div style="color:var(--border-strong);">|</div>'
      + '<div>Belum Lunas: <strong style="color:var(--danger);">' + esc(rp(belum)) + '</strong></div>'
      + '</div>'
      + '<div class="toolbar">'
      + '<div class="search-wrap">' + window.icon('search', 'ic-sm') + '<input type="search" id="tgh-search" class="input" placeholder="Cari nama santri..." value="' + esc(state.ui.tagihanSearch || '') + '"></div>'
      + '<div class="filter-pills">' + ['Semua', 'Lunas', 'Belum', 'Menunggak'].map(function (st) {
          return '<button type="button" class="filter-pill' + (filter === st ? ' active' : '') + '" data-tgh-filter="' + st + '">' + st + '</button>';
        }).join('') + '</div>'
      + '<button type="button" class="btn btn-soft btn-pill" data-action="open-bulk-reminder">' + window.icon('send', 'ic-sm') + '<span>Kirim Pengingat Massal' + (selectedIds.length ? (' (' + selectedIds.length + ')') : '') + '</span></button>'
      + '</div>'
      + '<div class="card" style="padding:0;overflow:hidden;"><div class="table-wrap"><table class="data-table">'
      + '<thead><tr><th style="width:42px;"><input type="checkbox" id="tgh-check-all" aria-label="Pilih semua"></th><th>Nama Santri</th><th>Nominal</th><th>Jatuh Tempo</th><th>Status</th><th>Aksi</th></tr></thead>'
      + '<tbody id="tgh-tbody">' + renderTagihanRowsHtml(state) + '</tbody></table></div></div>';
  }

  // ==========================================================================
  // 8. REKAP BULANAN + CETAK/BAGIKAN RAPOR SANTRI
  // ==========================================================================
  function buildRekapMetrics(state) {
    const ym = state.ui.rekapPeriode || window.NT_API.currentPeriode();
    const santriAktif = state.data.santri.filter(function (s) { return s.aktif; });
    const absMonth = state.data.absensi.filter(function (a) { return a.tanggal.slice(0, 7) === ym; });

    const pekanTotals = [0, 0, 0, 0], pekanHadir = [0, 0, 0, 0];
    absMonth.forEach(function (a) {
      const day = Number(a.tanggal.slice(8, 10)) || 1;
      const wk = Math.min(3, Math.floor((day - 1) / 7));
      pekanTotals[wk]++;
      if (a.status === 'H') pekanHadir[wk]++;
    });
    const weeklyPct = pekanTotals.map(function (tot, i) { return tot ? Math.round((pekanHadir[i] / tot) * 100) : 0; });

    const totalProgres = state.data.progres.filter(function (p) { return p.selesai; }).length;
    const epSeries = [Math.max(1, Math.round(totalProgres * 0.28)), Math.max(2, Math.round(totalProgres * 0.52)), Math.max(3, Math.round(totalProgres * 0.78)), totalProgres];

    const rows = santriAktif.map(function (s) {
      const sAbs = absMonth.filter(function (a) { return a.santriId === s.id; });
      const hadir = sAbs.filter(function (a) { return a.status === 'H'; }).length;
      const izin = sAbs.filter(function (a) { return a.status === 'I'; }).length;
      const alpa = sAbs.filter(function (a) { return a.status === 'A'; }).length;
      const epDone = state.data.progres.filter(function (p) { return p.santriId === s.id && p.selesai; }).length;
      const bill = state.data.tagihan.find(function (t) { return t.santriId === s.id && t.periode === ym; });
      return { santri: s, hadir: hadir, izin: izin, alpa: alpa, epDone: epDone, statusKas: bill ? bill.status : 'Belum Terbit' };
    });

    const totalH = rows.reduce(function (a, r) { return a + r.hadir; }, 0);
    const totalAll = rows.reduce(function (a, r) { return a + r.hadir + r.izin + r.alpa; }, 0);
    const avgPct = totalAll ? Math.round((totalH / totalAll) * 100) : 0;
    const lunasCount = rows.filter(function (r) { return r.statusKas === 'Lunas'; }).length;
    const belumCount = rows.length - lunasCount;

    const waRekap = (state.data.settings.templateRekap || '')
      .replace(/\{bulan\}/gi, per(ym))
      .replace(/\{kelas\}/gi, (state.data.settings.namaKelasDefault || 'Kelas Ngaji') + ' (' + (state.data.settings.namaUstadz || 'Ustadz') + ')')
      .replace(/\{kehadiran\}/gi, avgPct + '% (' + totalH + '/' + totalAll + ' catatan)')
      .replace(/\{episode\}/gi, String(totalProgres))
      .replace(/\{lunas\}/gi, String(lunasCount))
      .replace(/\{belum\}/gi, String(belumCount));

    return { ym: ym, weeklyPct: weeklyPct, epSeries: epSeries, rows: rows, waRekap: waRekap };
  }

  function renderBarChartSvg(values) {
    const labels = ['Pekan 1', 'Pekan 2', 'Pekan 3', 'Pekan 4'];
    const bars = values.map(function (v, idx) {
      const h = Math.max(8, Math.round((v / 100) * 140));
      const x = 62 + idx * 82, y = 170 - h;
      return '<rect x="' + x + '" y="' + y + '" width="38" height="' + h + '" rx="10" fill="url(#ntBarGrad)"/>'
        + '<text x="' + (x + 19) + '" y="' + (y - 6) + '" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">' + v + '%</text>'
        + '<text x="' + (x + 19) + '" y="192" text-anchor="middle" font-size="11" fill="var(--text-muted)">' + labels[idx] + '</text>';
    }).join('');
    return '<svg class="chart-svg" viewBox="0 0 400 205" role="img" aria-label="Grafik Kehadiran per Pekan">'
      + '<defs><linearGradient id="ntBarGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="100%" stop-color="#6d28d9"/></linearGradient></defs>'
      + '<line x1="42" y1="30" x2="380" y2="30" stroke="var(--border)" stroke-dasharray="3 3"/>'
      + '<line x1="42" y1="100" x2="380" y2="100" stroke="var(--border)" stroke-dasharray="3 3"/>'
      + '<line x1="42" y1="170" x2="380" y2="170" stroke="var(--border-strong)"/>'
      + '<text x="34" y="34" text-anchor="end" font-size="10" fill="var(--text-muted)">100%</text>'
      + '<text x="34" y="104" text-anchor="end" font-size="10" fill="var(--text-muted)">50%</text>'
      + '<text x="34" y="174" text-anchor="end" font-size="10" fill="var(--text-muted)">0%</text>'
      + bars + '</svg>';
  }

  function renderLineChartSvg(values) {
    const labels = ['Pekan 1', 'Pekan 2', 'Pekan 3', 'Pekan 4'];
    const maxVal = Math.max.apply(null, values.concat([10]));
    const pts = values.map(function (v, idx) {
      return { x: 80 + idx * 82, y: 170 - Math.round((v / maxVal) * 130), v: v, label: labels[idx] };
    });
    const poly = pts.map(function (p) { return p.x + ',' + p.y; }).join(' ');
    const dots = pts.map(function (p) {
      return '<circle cx="' + p.x + '" cy="' + p.y + '" r="8" fill="var(--surface-tint)"/>'
        + '<circle cx="' + p.x + '" cy="' + p.y + '" r="4.5" fill="var(--primary)"/>'
        + '<text x="' + p.x + '" y="' + (p.y - 12) + '" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">' + p.v + ' Ep</text>'
        + '<text x="' + p.x + '" y="192" text-anchor="middle" font-size="11" fill="var(--text-muted)">' + p.label + '</text>';
    }).join('');
    return '<svg class="chart-svg" viewBox="0 0 400 205" role="img" aria-label="Grafik Progres Episode">'
      + '<line x1="42" y1="40" x2="380" y2="40" stroke="var(--border)" stroke-dasharray="3 3"/>'
      + '<line x1="42" y1="105" x2="380" y2="105" stroke="var(--border)" stroke-dasharray="3 3"/>'
      + '<line x1="42" y1="170" x2="380" y2="170" stroke="var(--border-strong)"/>'
      + '<polyline fill="none" stroke="var(--primary)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="' + poly + '"/>'
      + dots + '</svg>';
  }

  function renderRekap(state) {
    const m = buildRekapMetrics(state);
    return '<div class="toolbar no-print">'
      + '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><label for="rkp-periode" style="font-weight:700;">Bulan:</label><input type="month" id="rkp-periode" class="input" style="width:auto;" value="' + esc(m.ym) + '"></div>'
      + '<div style="display:flex;gap:10px;flex-wrap:wrap;">'
      + '<button type="button" class="btn btn-outline btn-pill" data-action="export-excel">' + window.icon('download', 'ic-sm') + '<span>Unduh Excel</span></button>'
      + '<button type="button" class="btn btn-soft btn-pill" data-action="export-pdf">' + window.icon('file', 'ic-sm') + '<span>Unduh PDF</span></button>'
      + '</div></div>'
      + '<div class="grid-2">'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Kehadiran per Pekan</h2><span class="pill-badge">' + esc(per(m.ym)) + '</span></div>' + renderBarChartSvg(m.weeklyPct) + '</div>'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Progres Episode</h2><span class="pill-badge">' + esc(per(m.ym)) + '</span></div>' + renderLineChartSvg(m.epSeries) + '</div>'
      + '</div>'
      + '<div class="card" style="padding:0;overflow:hidden;">'
      + '<div class="card-header" style="padding:18px 22px 12px;margin:0;"><h2 class="card-title">Daftar Rekap & Rapor Santri</h2><span class="pill-badge">Total: ' + m.rows.length + ' Santri</span></div>'
      + '<div class="table-wrap"><table class="data-table">'
      + '<thead><tr><th>Nama Santri</th><th>Hadir</th><th>Izin</th><th>Alpa</th><th>Episode Selesai</th><th>Status Kas</th><th class="no-print">Rapor Ortu</th></tr></thead><tbody>'
      + m.rows.map(function (r) {
          const cls = r.statusKas === 'Lunas' ? 'st-lunas' : (r.statusKas === 'Menunggak' ? 'st-menunggak' : 'st-belum');
          return '<tr><td><strong>' + esc(r.santri.nama) + '</strong></td><td>' + r.hadir + '</td><td>' + r.izin + '</td><td>' + r.alpa + '</td><td>' + r.epDone + ' Episode</td><td><span class="status-badge ' + cls + '">' + esc(r.statusKas) + '</span></td>'
            + '<td class="no-print"><button type="button" class="btn btn-soft btn-sm btn-pill" data-action="open-rapor" data-santri-id="' + esc(r.santri.id) + '">' + window.icon('file', 'ic-sm') + '<span>Rapor PDF</span></button></td></tr>';
        }).join('')
      + '</tbody></table></div></div>'
      + '<div class="card"><div class="card-header"><h2 class="card-title">Teks Rekap WA</h2><button type="button" class="btn btn-primary btn-sm btn-pill no-print" data-action="copy-text" data-copy="' + esc(m.waRekap) + '">' + window.icon('copy', 'ic-sm') + '<span>Salin</span></button></div><div class="wa-preview">' + esc(m.waRekap) + '</div></div>';
  }

  // ==========================================================================
  // 9. PENGATURAN ADMIN (7 SUB-TAB TERMASUK MIGRASI DATABASE)
  // ==========================================================================
  function renderPengaturan(state) {
    const tab = state.ui.settingsTab || 'santri';
    const s = state.data.settings;
    const tabs = [
      { id: 'santri', label: 'Data Santri' },
      { id: 'episode', label: 'Daftar Episode' },
      { id: 'kas', label: 'Nominal Kas' },
      { id: 'template', label: 'Template Pesan' },
      { id: 'akun', label: 'Akun & Staf' },
      { id: 'wa', label: 'Kontak WA' },
      { id: 'migrasi', label: 'Migrasi Database' }
    ];

    let panel = '';
    if (tab === 'santri') {
      panel = '<div class="card">'
        + '<div class="card-header"><h2 class="card-title">Data Santri & Beasiswa Kas</h2><button type="button" class="btn btn-primary btn-sm btn-pill" data-action="open-santri-modal">' + window.icon('plus', 'ic-sm') + '<span>Tambah Santri</span></button></div>'
        + '<div class="table-wrap"><table class="data-table"><thead><tr><th>Nama Santri</th><th>Nomor WA Ortu</th><th>Email Ortu</th><th>Beasiswa / Potongan</th><th>Aktif</th><th>Aksi</th></tr></thead><tbody>'
        + state.data.santri.map(function (st) {
            const potTxt = st.potonganTipe === 'GRATIS' ? '<span class="status-badge st-lunas">Gratis 100%</span>'
              : (st.potonganTipe === 'PERSEN' ? ('<span class="status-badge st-berjalan">-' + st.potonganNilai + '%</span>')
              : (st.potonganTipe === 'NOMINAL' ? ('<span class="status-badge st-berjalan">-' + esc(rp(st.potonganNilai)) + '</span>') : '-'));
            return '<tr>'
              + '<td><strong>' + esc(st.nama) + '</strong><div style="font-size:12px;color:var(--text-muted);">' + esc(st.level || st.kelas) + '</div></td>'
              + '<td>' + esc(st.noWa || '-') + (st.optOutWa ? ' <span class="status-badge st-terkunci">Opt-Out</span>' : '') + '</td>'
              + '<td>' + esc(st.emailOrtu || '-') + '</td>'
              + '<td>' + potTxt + '</td>'
              + '<td><label class="switch"><input type="checkbox" data-toggle-santri="' + esc(st.id) + '"' + (st.aktif ? ' checked' : '') + '><span class="slider"></span></label></td>'
              + '<td><button type="button" class="btn btn-outline btn-sm" data-action="open-santri-modal" data-santri-id="' + esc(st.id) + '">' + window.icon('edit', 'ic-sm') + '</button></td></tr>';
          }).join('')
        + '</tbody></table></div></div>';
    } else if (tab === 'episode') {
      panel = '<div class="card">'
        + '<div class="card-header"><h2 class="card-title">Daftar Episode Materi</h2><button type="button" class="btn btn-primary btn-sm btn-pill" data-action="open-episode-modal">' + window.icon('plus', 'ic-sm') + '<span>Tambah Episode</span></button></div>'
        + '<div class="list-stack">' + state.data.episodes.map(function (ep) {
            const cls = ep.status === 'Selesai' ? 'st-selesai' : (ep.status === 'Berjalan' ? 'st-berjalan' : 'st-terkunci');
            return '<div class="list-row"><div><div style="font-weight:700;">' + esc(ep.kode + ': ' + ep.judul) + ' <span class="status-badge ' + cls + '" style="margin-left:6px;">' + esc(ep.status) + '</span></div><div style="font-size:12.5px;color:var(--text-muted);">' + esc(ep.deskripsi || '-') + '</div></div>'
              + '<div style="display:flex;gap:8px;"><button type="button" class="btn btn-outline btn-sm" data-action="open-episode-modal" data-ep-id="' + esc(ep.id) + '">' + window.icon('edit', 'ic-sm') + '</button><button type="button" class="btn btn-danger-soft btn-sm" data-action="delete-episode" data-ep-id="' + esc(ep.id) + '">' + window.icon('trash', 'ic-sm') + '</button></div></div>';
          }).join('') + '</div></div>';
    } else if (tab === 'kas') {
      panel = '<form class="card" id="form-settings-kas">'
        + '<div class="card-header"><h2 class="card-title">Nominal Kas & Identitas Kelas</h2></div>'
        + '<div class="grid-2">'
        + '<div class="field"><label for="set-lembaga">Nama Aplikasi / TPA</label><input id="set-lembaga" class="input" name="namaLembaga" value="' + esc(s.namaLembaga) + '"></div>'
        + '<div class="field"><label for="set-kelas">Nama Kelas Default</label><input id="set-kelas" class="input" name="namaKelasDefault" value="' + esc(s.namaKelasDefault) + '"></div>'
        + '<div class="field"><label for="set-nominal">Nominal Kas Bulanan (Rp)</label><input id="set-nominal" type="number" min="1000" step="1000" class="input" name="nominalKas" value="' + esc(s.nominalKas) + '" required></div>'
        + '<div class="field"><label for="set-jt">Tanggal Jatuh Tempo Tiap Bulan (1–28)</label><input id="set-jt" type="number" min="1" max="28" class="input" name="tanggalJatuhTempo" value="' + esc(s.tanggalJatuhTempo) + '" required></div>'
        + '</div><div style="display:flex;justify-content:flex-end;margin-top:8px;"><button type="submit" class="btn btn-primary btn-pill">Simpan Pengaturan Kas</button></div></form>';
    } else if (tab === 'template') {
      panel = '<form class="card" id="form-settings-template">'
        + '<div class="card-header"><h2 class="card-title">Template Pesan WA & Email</h2></div>'
        + '<div class="field"><label for="set-tpl-rem">Template Pengingat Tagihan</label><textarea id="set-tpl-rem" class="textarea" name="templatePengingat">' + esc(s.templatePengingat) + '</textarea><span class="field-hint">Placeholder otomatis: <code>{nama}</code>, <code>{nominal}</code>, <code>{jatuh_tempo}</code></span></div>'
        + '<div class="field"><label for="set-tpl-rkp">Template Rekap Bulanan WA</label><textarea id="set-tpl-rkp" class="textarea" name="templateRekap">' + esc(s.templateRekap) + '</textarea></div>'
        + '<div style="display:flex;justify-content:flex-end;"><button type="submit" class="btn btn-primary btn-pill">Simpan Template</button></div></form>';
    } else if (tab === 'akun') {
      panel = '<div class="card">'
        + '<div class="card-header"><h2 class="card-title">Akun Pengajar & Staf (RBAC)</h2></div>'
        + '<form id="form-settings-akun" style="margin-bottom:20px;padding-bottom:18px;border-bottom:1px solid var(--border);"><div class="grid-2">'
        + '<div class="field"><label>Nama Admin (Pengajar)</label><input class="input" name="namaUstadz" value="' + esc(s.namaUstadz) + '"></div>'
        + '<div class="field"><label>Nama Staf / Asisten</label><input class="input" name="namaStaf" value="' + esc(s.namaStaf) + '"></div>'
        + '</div><button type="submit" class="btn btn-soft btn-pill">Simpan Nama Profil</button></form>'
        + '<form id="form-change-pin"><h3 class="card-title" style="margin-bottom:12px;">Ubah PIN Login (Hash + Salt 300x di Script Properties)</h3><div class="grid-2">'
        + '<div class="field"><label>Peran Target</label><select class="select" name="targetRole"><option value="admin">Admin (Pengajar) — Akses Penuh</option><option value="staf">Staf / Asisten — Absensi & Jurnal Saja</option></select></div>'
        + '<div class="field"><label>PIN Baru (6 Digit Angka)</label><input type="password" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" class="input" name="pinBaru" placeholder="6 digit angka" required></div>'
        + '</div><button type="submit" class="btn btn-primary btn-pill">Perbarui PIN</button></form></div>';
    } else if (tab === 'wa') {
      const sec = state.data.secretsInfo || {};
      panel = '<div class="card">'
        + '<div class="card-header"><h2 class="card-title">Integrasi WhatsApp (Fonnte) & Email</h2></div>'
        + '<form id="form-settings-notif" style="margin-bottom:20px;padding-bottom:18px;border-bottom:1px solid var(--border);">'
        + '<div class="list-row"><div><strong>Aktifkan Notifikasi WhatsApp</strong><div class="field-hint">Antrean non-blocking via Fonnte API (jeda aman anti-banned).</div></div><label class="switch"><input type="checkbox" name="notifWaAktif"' + (s.notifWaAktif ? ' checked' : '') + '><span class="slider"></span></label></div>'
        + '<div class="list-row"><div><strong>Aktifkan Notifikasi Email (Gmail MailApp)</strong><div class="field-hint">Mengirim pengingat ke email wali santri.</div></div><label class="switch"><input type="checkbox" name="notifEmailAktif"' + (s.notifEmailAktif ? ' checked' : '') + '><span class="slider"></span></label></div>'
        + '<div style="margin-top:12px;"><button type="submit" class="btn btn-soft btn-pill">Simpan Saklar Kanal</button></div></form>'
        + '<form id="form-save-fonnte" style="margin-bottom:20px;padding-bottom:18px;border-bottom:1px solid var(--border);">'
        + '<div class="field"><label>Token API Fonnte (Script Properties)</label><input type="password" class="input" name="token" placeholder="' + (sec.fonnteAda ? ('Tersimpan: ' + sec.fonnteMasked + ' (kosongkan jika tetap)') : 'Masukkan Token Fonnte Anda...') + '">'
        + '<span class="field-hint">Status: ' + (sec.fonnteAda ? ('<strong>Tersimpan (' + esc(sec.fonnteMasked) + ')</strong>') : 'Belum diisi') + '.</span></div>'
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;"><button type="submit" class="btn btn-primary btn-pill">Simpan Token Fonnte</button>' + (sec.fonnteAda ? '<button type="button" class="btn btn-danger-soft btn-pill" data-action="delete-fonnte">Hapus Token</button>' : '') + '</div></form>'
        + '<form id="form-test-wa"><div class="field"><label>Uji Kirim Pesan ke Nomor Sendiri (628xxx)</label><div style="display:flex;gap:10px;flex-wrap:wrap;"><input type="tel" class="input" style="flex:1;min-width:200px;" name="noWa" placeholder="6281234567890" required><button type="submit" class="btn btn-outline btn-pill">Kirim Uji Coba</button></div></div></form></div>';
    } else if (tab === 'migrasi') {
      const mr = state.ui.migrasiReport;
      panel = '<div class="card">'
        + '<div class="card-header"><h2 class="card-title">Migrasi & Delta-Sync Spreadsheet Lama</h2><span class="pill-badge">Aman & Idempoten</span></div>'
        + '<p style="color:var(--text-muted);margin-bottom:16px;">Pindahkan data dari Google Spreadsheet versi lama tanpa menyentuh atau mengubah file lama (baca berbasis nama header, upsert idempoten, tagihan Lunas terlindungi).</p>'
        + '<div class="field"><label for="mig-src">URL atau Spreadsheet ID Lama</label><input id="mig-src" class="input" placeholder="https://docs.google.com/spreadsheets/d/1AbCdEf.../edit" value="' + esc(state.ui.migrasiSource || '') + '"></div>'
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;">'
        + '<button type="button" class="btn btn-soft btn-pill" data-action="migrasi-dryrun">1. Pindai Simulasi (Dry-Run)</button>'
        + '<button type="button" class="btn btn-primary btn-pill" data-action="migrasi-execute">2. Jalankan Sinkronisasi (Upsert)</button>'
        + '</div>'
        + (mr
          ? '<div class="card" style="background:var(--surface-soft);padding:16px;">'
            + '<div style="font-weight:700;margin-bottom:10px;">Hasil ' + (mr.dryRun ? 'Simulasi Dry-Run' : 'Eksekusi Sinkronisasi') + ' — ' + esc(mr.sourceName) + '</div>'
            + '<div class="table-wrap"><table class="data-table" style="min-width:460px;"><thead><tr><th>Sheet</th><th>Ditemukan</th><th>Tambah Baru</th><th>Diperbarui</th><th>Dilewati</th></tr></thead><tbody>'
            + (mr.sheets || []).map(function (sh) {
                return '<tr><td><strong>' + esc(sh.sheet) + '</strong></td><td>' + sh.found + '</td><td style="color:var(--success);font-weight:700;">+' + sh.inserted + '</td><td style="color:var(--primary);font-weight:700;">' + sh.updated + '</td><td>' + sh.skipped + '</td></tr>';
              }).join('')
            + '</tbody></table></div></div>'
          : '')
        + '</div>';
    }

    return '<div class="grid-settings">'
      + '<nav class="settings-nav" aria-label="Kategori Pengaturan">'
      + tabs.map(function (t) {
          return '<button type="button" class="settings-tab' + (tab === t.id ? ' active' : '') + '" data-settings-tab="' + t.id + '"><span>' + t.label + '</span>' + (tab === t.id ? window.icon('chevronRight', 'ic-sm') : '') + '</button>';
        }).join('')
      + '</nav>'
      + '<div style="display:flex;flex-direction:column;gap:14px;">' + panel
      + '<div class="card" style="padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">'
      + '<span style="display:flex;align-items:center;gap:8px;color:var(--text-muted);font-size:13px;">' + window.icon('lock', 'ic-sm') + '<span>Hanya admin yang dapat mengubah pengaturan ini.</span></span>'
      + (window.NT_API.isDemoMode() ? '<button type="button" class="btn btn-danger-soft btn-sm" data-action="reset-demo">Reset Data Demo</button>' : '')
      + '</div></div></div>';
  }

  // ==========================================================================
  // 10. MODALS (PENGINGAT, SANTRI+BEASISWA, EPISODE, KWITANSI QR, RAPOR QR)
  // ==========================================================================
  function renderReminderModal(state, targets) {
    const channel = state.ui.reminderChannel || 'Keduanya';
    const tpl = state.data.settings.templatePengingat || '';
    const first = targets[0];
    const waDirectLink = (first && first.noWa)
      ? ('https://wa.me/' + first.noWa + '?text=' + encodeURIComponent(tpl.replace(/\{nama\}/gi, first.nama).replace(/\{nominal\}/gi, rp(first.nominal)).replace(/\{jatuh_tempo\}/gi, tgl(first.jatuhTempo))))
      : '';

    return '<div class="modal-backdrop" data-close-modal="backdrop"><div class="modal-card" role="dialog" aria-modal="true">'
      + '<div class="modal-header"><h2 class="card-title">Kirim Pengingat ke Orang Tua</h2><button type="button" class="icon-btn" data-action="close-modal">' + window.icon('close') + '</button></div>'
      + '<div class="field"><label>Kanal</label><div class="channel-grid">' + ['WhatsApp', 'Email', 'Keduanya'].map(function (c) {
          return '<button type="button" class="channel-opt' + (channel === c ? ' active' : '') + '" data-rem-channel="' + c + '">' + c + '</button>';
        }).join('') + '</div></div>'
      + '<div class="card" style="padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;background:var(--surface-soft);"><strong>Penerima: ' + targets.length + ' santri</strong>' + window.icon('kelas') + '</div>'
      + '<div class="field"><label for="rem-msg">Isi Pesan</label><textarea id="rem-msg" class="textarea" style="min-height:115px;">' + esc(tpl) + '</textarea><span class="field-hint">Placeholder otomatis: <code>{nama}</code>, <code>{nominal}</code>, <code>{jatuh_tempo}</code></span></div>'
      + (targets.length === 1 && waDirectLink ? '<div style="margin-top:8px;"><a class="btn btn-soft btn-sm" style="width:100%;" href="' + esc(waDirectLink) + '" target="_blank" rel="noopener">' + window.icon('chat', 'ic-sm') + '<span>Atau Buka Langsung di WhatsApp (wa.me)</span></a></div>' : '')
      + '<div class="modal-footer"><button type="button" class="btn btn-outline btn-pill" data-action="close-modal">Batal</button><button type="button" class="btn btn-primary btn-pill" data-action="submit-reminder">Kirim Sekarang</button></div></div></div>';
  }

  function renderSantriModal(s) {
    s = s || { id: '', nama: '', kelas: 'Kelas Sore', level: 'Iqra 1', noWa: '', emailOrtu: '', namaOrtu: '', potonganTipe: '', potonganNilai: 0, optOutWa: false, aktif: true };
    return '<div class="modal-backdrop" data-close-modal="backdrop"><div class="modal-card" role="dialog" aria-modal="true">'
      + '<div class="modal-header"><h2 class="card-title">' + (s.id ? 'Edit Data Santri' : 'Tambah Santri Baru') + '</h2><button type="button" class="icon-btn" data-action="close-modal">' + window.icon('close') + '</button></div>'
      + '<form id="form-santri"><input type="hidden" name="id" value="' + esc(s.id) + '">'
      + '<div class="field"><label>Nama Lengkap Santri</label><input class="input" name="nama" value="' + esc(s.nama) + '" required placeholder="Contoh: Ahmad Fauzan"></div>'
      + '<div class="grid-2"><div class="field"><label>Kelas</label><input class="input" name="kelas" value="' + esc(s.kelas) + '"></div><div class="field"><label>Level / Jilid</label><input class="input" name="level" value="' + esc(s.level) + '" placeholder="Iqra 4 · Hal. 12"></div></div>'
      + '<div class="field"><label>Nama Orang Tua / Wali</label><input class="input" name="namaOrtu" value="' + esc(s.namaOrtu) + '"></div>'
      + '<div class="grid-2"><div class="field"><label>Nomor WA Ortu (628xxx)</label><input class="input" type="tel" name="noWa" value="' + esc(s.noWa) + '" placeholder="6281234567890"></div><div class="field"><label>Email Orang Tua</label><input class="input" type="email" name="emailOrtu" value="' + esc(s.emailOrtu) + '" placeholder="wali@email.com"></div></div>'
      + '<div class="grid-2">'
      + '<div class="field"><label>Potongan / Beasiswa Kas</label><select class="select" name="potonganTipe">'
      + [['', 'Normal (Tanpa Potongan)'], ['GRATIS', 'Beasiswa Gratis 100%'], ['PERSEN', 'Potongan Persen (%)'], ['NOMINAL', 'Potongan Nominal (Rp)']].map(function (opt) {
          return '<option value="' + opt[0] + '"' + ((s.potonganTipe || '') === opt[0] ? ' selected' : '') + '>' + opt[1] + '</option>';
        }).join('')
      + '</select></div>'
      + '<div class="field"><label>Nilai Potongan (% atau Rp)</label><input class="input" type="number" min="0" name="potonganNilai" value="' + esc(s.potonganNilai || 0) + '"></div>'
      + '</div>'
      + '<label style="display:flex;align-items:center;gap:10px;margin-top:4px;cursor:pointer;"><input type="checkbox" name="optOutWa"' + (s.optOutWa ? ' checked' : '') + ' style="width:17px;height:17px;accent-color:var(--primary);"><span>Wali meminta Opt-Out dari broadcast WhatsApp</span></label>'
      + '<div class="modal-footer"><button type="button" class="btn btn-outline btn-pill" data-action="close-modal">Batal</button><button type="submit" class="btn btn-primary btn-pill">Simpan Santri</button></div></form></div></div>';
  }

  function renderEpisodeModal(ep, allEps) {
    ep = ep || { id: '', urutan: allEps.length + 1, kode: 'Ep. ' + (allEps.length + 1), judul: '', deskripsi: '', prasyaratId: '', status: 'Terkunci', materi: [] };
    const firstMat = (ep.materi && ep.materi[0]) || { tipe: 'PDF', judul: '', url: '' };
    return '<div class="modal-backdrop" data-close-modal="backdrop"><div class="modal-card" role="dialog" aria-modal="true">'
      + '<div class="modal-header"><h2 class="card-title">' + (ep.id ? 'Edit Episode' : 'Tambah Episode Baru') + '</h2><button type="button" class="icon-btn" data-action="close-modal">' + window.icon('close') + '</button></div>'
      + '<form id="form-episode"><input type="hidden" name="id" value="' + esc(ep.id) + '">'
      + '<div class="grid-2"><div class="field"><label>Kode Episode</label><input class="input" name="kode" value="' + esc(ep.kode) + '" required></div><div class="field"><label>Urutan</label><input class="input" type="number" min="1" name="urutan" value="' + esc(ep.urutan) + '" required></div></div>'
      + '<div class="field"><label>Judul Episode</label><input class="input" name="judul" value="' + esc(ep.judul) + '" required></div>'
      + '<div class="field"><label>Deskripsi Singkat</label><textarea class="textarea" name="deskripsi" style="min-height:72px;">' + esc(ep.deskripsi) + '</textarea></div>'
      + '<div class="grid-2"><div class="field"><label>Episode Prasyarat</label><select class="select" name="prasyaratId"><option value="">Tidak ada prasyarat</option>'
      + allEps.filter(function (x) { return x.id !== ep.id; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (ep.prasyaratId === x.id ? ' selected' : '') + '>' + esc(x.kode + ': ' + x.judul) + '</option>'; }).join('')
      + '</select></div><div class="field"><label>Status</label><select class="select" name="status">'
      + ['Berjalan', 'Selesai', 'Terkunci'].map(function (st) { return '<option value="' + st + '"' + (ep.status === st ? ' selected' : '') + '>' + st + '</option>'; }).join('')
      + '</select></div></div>'
      + '<div class="field"><label>Judul Materi Drive (Opsional)</label><input class="input" name="materiJudul" value="' + esc(firstMat.judul) + '"></div>'
      + '<div class="field"><label>Link Google Drive / Video (Opsional)</label><input class="input" type="url" name="materiUrl" value="' + esc(firstMat.url) + '"></div>'
      + '<div class="modal-footer"><button type="button" class="btn btn-outline btn-pill" data-action="close-modal">Batal</button><button type="submit" class="btn btn-primary btn-pill">Simpan Episode</button></div></form></div></div>';
  }

  function renderKwitansiModal(t, s, pby, settings) {
    const noKw = (pby && pby.noKwitansi) || t.noKwitansi || 'KW-DEMO';
    const kode = (pby && pby.verifKode) || 'VALID';
    const verifyUrl = window.location.origin + window.location.pathname + '#kwitansi=' + encodeURIComponent(noKw + '.' + kode);
    return '<div class="modal-backdrop" data-close-modal="backdrop"><div class="modal-card" role="dialog" aria-modal="true">'
      + '<div class="modal-header no-print"><h2 class="card-title">Kwitansi Resmi Ber-QR HMAC</h2><button type="button" class="icon-btn" data-action="close-modal">' + window.icon('close') + '</button></div>'
      + '<div class="card" style="background:var(--surface-soft);text-align:center;">'
      + '<div class="pill-badge" style="margin-bottom:8px;">LUNAS · TERVERIFIKASI</div>'
      + '<h3 class="font-display" style="font-size:22px;">' + esc(settings.namaLembaga || 'NgajiTrack') + '</h3>'
      + '<div style="font-size:12.5px;color:var(--text-muted);margin-bottom:14px;">No. Kwitansi: <strong>' + esc(noKw) + '</strong></div>'
      + '<div style="margin-bottom:14px;">' + renderQrVisualSvg(verifyUrl) + '</div>'
      + '<div class="list-stack" style="text-align:left;">'
      + '<div class="list-row"><span>Santri</span><strong>' + esc(s ? s.nama : '-') + '</strong></div>'
      + '<div class="list-row"><span>Periode</span><strong>' + esc(per(t.periode)) + '</strong></div>'
      + '<div class="list-row"><span>Tanggal Lunas</span><strong>' + esc(tgl(t.tanggalLunas)) + '</strong></div>'
      + '<div class="list-row"><span>Nominal Dibayar</span><strong style="color:var(--primary);font-size:16px;">' + esc(rp(t.jumlah)) + '</strong></div>'
      + '<div class="list-row"><span>Signature HMAC</span><code>' + esc(kode) + '</code></div>'
      + '</div></div>'
      + '<div class="modal-footer no-print">'
      + '<button type="button" class="btn btn-soft btn-pill" data-action="copy-text" data-copy="' + esc(verifyUrl) + '">Salin Link Verifikasi</button>'
      + '<button type="button" class="btn btn-primary btn-pill" data-action="export-pdf">Cetak / Simpan PDF</button>'
      + '</div></div></div>';
  }

  function renderRaporModal(s, ym, state, shareUrl) {
    const abs = state.data.absensi.filter(function (a) { return a.santriId === s.id && a.tanggal.slice(0, 7) === ym; });
    const hadir = abs.filter(function (a) { return a.status === 'H'; }).length;
    const izin = abs.filter(function (a) { return a.status === 'I'; }).length;
    const alpa = abs.filter(function (a) { return a.status === 'A'; }).length;
    const epDone = state.data.progres.filter(function (p) { return p.santriId === s.id && p.selesai; }).length;
    const setoran = state.data.nilai.filter(function (n) { return n.santriId === s.id && n.jenis === 'Setoran'; });
    const avgLancar = setoran.length ? (setoran.reduce(function (a, b) { return a + b.kelancaran; }, 0) / setoran.length).toFixed(1) : '-';
    const avgTajwid = setoran.length ? (setoran.reduce(function (a, b) { return a + b.tajwid; }, 0) / setoran.length).toFixed(1) : '-';

    return '<div class="modal-backdrop" data-close-modal="backdrop"><div class="modal-card" style="max-width:560px;" role="dialog" aria-modal="true">'
      + '<div class="modal-header no-print"><h2 class="card-title">Rapor Perkembangan Santri</h2><button type="button" class="icon-btn" data-action="close-modal">' + window.icon('close') + '</button></div>'
      + '<div class="card" style="background:var(--surface-soft);">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;border-bottom:1px solid var(--border);padding-bottom:12px;">'
      + '<div><div class="pill-badge" style="margin-bottom:4px;">RAPOR BULANAN · ' + esc(per(ym)) + '</div><h3 class="font-display" style="font-size:21px;">' + esc(s.nama) + '</h3><div style="font-size:12.5px;color:var(--text-muted);">' + esc(s.kelas + ' · ' + s.level) + '</div></div>'
      + renderQrVisualSvg(shareUrl)
      + '</div>'
      + '<div class="list-stack">'
      + '<div class="list-row"><span>Kehadiran Bulan Ini</span><strong>' + hadir + ' Hadir · ' + izin + ' Izin · ' + alpa + ' Alpa</strong></div>'
      + '<div class="list-row"><span>Total Episode Tuntas</span><strong>' + epDone + ' / ' + state.data.episodes.length + ' Episode</strong></div>'
      + '<div class="list-row"><span>Rata-rata Kelancaran & Tajwid</span><strong>' + avgLancar + ' / 5 &middot; ' + avgTajwid + ' / 5</strong></div>'
      + '<div class="list-row"><span>Pengajar</span><strong>' + esc(state.data.settings.namaUstadz) + '</strong></div>'
      + '</div></div>'
      + '<div class="modal-footer no-print">'
      + '<button type="button" class="btn btn-soft btn-pill" data-action="copy-text" data-copy="' + esc(shareUrl) + '">' + window.icon('link', 'ic-sm') + '<span>Salin Link untuk Ortu</span></button>'
      + '<button type="button" class="btn btn-primary btn-pill" data-action="export-pdf">' + window.icon('download', 'ic-sm') + '<span>Cetak / Simpan PDF</span></button>'
      + '</div></div></div>';
  }

  function renderProfileModal(state) {
    return '<div class="modal-backdrop" data-close-modal="backdrop"><div class="modal-card" style="max-width:380px;" role="dialog" aria-modal="true">'
      + '<div class="modal-header"><h2 class="card-title">Profil Sesi</h2><button type="button" class="icon-btn" data-action="close-modal">' + window.icon('close') + '</button></div>'
      + '<div style="display:flex;align-items:center;gap:14px;margin-bottom:18px;"><div class="avatar" style="width:52px;height:52px;font-size:18px;">' + esc(ini(state.user.nama)) + '</div>'
      + '<div><div style="font-weight:700;font-size:16px;">' + esc(state.user.nama) + '</div><div class="pill-badge" style="margin-top:4px;">' + (state.user.role === 'admin' ? 'Admin (Pengajar)' : 'Staf / Asisten') + '</div></div></div>'
      + '<div style="display:flex;flex-direction:column;gap:10px;">'
      + '<button type="button" class="btn btn-soft" data-action="sync-now">' + window.icon('refresh', 'ic-sm') + '<span>Sinkronkan Data Terbaru</span></button>'
      + '<button type="button" class="btn btn-danger-soft" data-action="logout">' + window.icon('logout', 'ic-sm') + '<span>Keluar / Kunci Layar</span></button>'
      + '</div></div></div>';
  }

  function renderVerifyReceipt(res) {
    const ok = res && res.success && res.data && res.data.valid;
    return '<main class="login-card">'
      + '<div class="login-logo">' + window.icon(ok ? 'checkBox' : 'warning', 'ic-lg') + '</div>'
      + '<h1 class="login-title" style="font-size:24px;">' + (ok ? 'Kwitansi Asli & Sah' : 'Kwitansi Tidak Valid') + '</h1>'
      + '<p class="login-sub">' + esc(ok ? 'Terverifikasi oleh tanda tangan digital HMAC NgajiTrack.' : (res && res.message) || 'Kode verifikasi tidak cocok.') + '</p>'
      + (ok
        ? '<div class="list-stack" style="text-align:left;margin-bottom:20px;">'
          + '<div class="list-row"><span>Nomor Kwitansi</span><strong>' + esc(res.data.noKwitansi) + '</strong></div>'
          + '<div class="list-row"><span>Santri</span><strong>' + esc(res.data.namaSamaran) + '</strong></div>'
          + '<div class="list-row"><span>Nominal</span><strong style="color:var(--primary);">' + esc(rp(res.data.jumlah)) + '</strong></div>'
          + '<div class="list-row"><span>Tanggal Bayar</span><strong>' + esc(tgl(res.data.tanggalBayar)) + '</strong></div>'
          + '</div>'
        : '')
      + '<a href="#/dashboard" class="btn btn-primary" style="width:100%;">Buka Aplikasi NgajiTrack</a></main>';
  }

  function renderPublicRaporView(res) {
    const ok = res && res.success && res.data && res.data.valid;
    const d = ok ? res.data : null;
    return '<main class="login-card" style="max-width:520px;">'
      + '<div class="login-logo">' + window.icon(ok ? 'book' : 'warning', 'ic-lg') + '</div>'
      + '<h1 class="login-title" style="font-size:24px;">' + (ok ? ('Rapor Santri — ' + esc(d.nama)) : 'Tautan Rapor Tidak Valid') + '</h1>'
      + '<p class="login-sub">' + esc(ok ? (d.lembaga + ' · Periode ' + per(d.periode)) : ((res && res.message) || 'Tautan tidak sah.')) + '</p>'
      + (ok
        ? '<div class="list-stack" style="text-align:left;margin-bottom:20px;">'
          + '<div class="list-row"><span>Kelas / Level</span><strong>' + esc(d.kelas + ' · ' + d.level) + '</strong></div>'
          + '<div class="list-row"><span>Kehadiran</span><strong>' + d.hadir + ' Hadir · ' + d.izin + ' Izin · ' + d.alpa + ' Alpa</strong></div>'
          + '<div class="list-row"><span>Episode Tuntas</span><strong>' + d.episodeSelesai + ' Episode</strong></div>'
          + '<div class="list-row"><span>Pengajar</span><strong>' + esc(d.ustadz) + '</strong></div>'
          + '</div>'
          + '<button type="button" class="btn btn-primary no-print" style="width:100%;" onclick="window.print()">Cetak / Simpan PDF</button>'
        : '<a href="#/dashboard" class="btn btn-primary" style="width:100%;">Kembali</a>')
      + '</main>';
  }

  window.NT_VIEWS = {
    renderSidebar: renderSidebar,
    renderMobileDrawer: renderMobileDrawer,
    renderBottomNav: renderBottomNav,
    renderTopbar: renderTopbar,
    renderLogin: renderLogin,
    renderDashboard: renderDashboard,
    renderAbsensi: renderAbsensi,
    renderJurnal: renderJurnal,
    renderKelas: renderKelas,
    renderPenilaian: renderPenilaian,
    renderTagihan: renderTagihan,
    renderTagihanRowsHtml: renderTagihanRowsHtml,
    renderRekap: renderRekap,
    renderPengaturan: renderPengaturan,
    renderReminderModal: renderReminderModal,
    renderSantriModal: renderSantriModal,
    renderEpisodeModal: renderEpisodeModal,
    renderKwitansiModal: renderKwitansiModal,
    renderRaporModal: renderRaporModal,
    renderProfileModal: renderProfileModal,
    renderVerifyReceipt: renderVerifyReceipt,
    renderPublicRaporView: renderPublicRaporView,
    buildWaJournalText: buildWaJournalText,
    buildRekapMetrics: buildRekapMetrics
  };
})();
