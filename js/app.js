/**
 * ============================================================================
 * NGAJITRACK — CONTROLLER SPA ZERO-DELAY (OPTIMISTIC UI + SCALE TURBO)
 * ============================================================================
 * - Perpindahan antar menu & sub-tab 0ms murni sinkron di memori (tanpa jeda)
 * - Aksi tulis (Absensi, Jurnal, Nilai, Lunas, Batal, Checklist, Toggle Santri)
 *   langsung memperbarui UI secara Optimistic (0ms) + sinkronisasi latar belakang
 *   dengan rollback otomatis jika server gagal!
 * - Filter & pencarian melakukan update terarah tanpa kehilangan fokus kursor.
 * ============================================================================
 */
(function () {
  const THEME_KEY = 'ngajitrack_theme_v1';
  const SWR_TTL_MS = 60000;

  const state = {
    user: null,
    data: null,
    dataHash: '',
    lastSyncTs: 0,
    route: 'dashboard',
    installPrompt: null,
    ui: {
      absenTanggal: window.NT_API.todayIso(),
      absenDraft: {},
      jurnalForm: {
        tanggal: window.NT_API.todayIso(),
        sesi: 'Sesi Sore 1 (15:30 - 16:45)',
        episodeId: '',
        episodeJudul: '',
        materi: '',
        catatan: ''
      },
      kelasSearch: '',
      selectedEpisodeId: '',
      episodeChecklistDraft: null,
      nilaiForm: { jenis: 'Setoran', santriId: '', kelancaran: 5, tajwid: 5, nilaiKuis: '', catatan: '' },
      tagihanPeriode: window.NT_API.currentPeriode(),
      tagihanFilter: 'Semua',
      tagihanSearch: '',
      tagihanSelected: [],
      reminderChannel: 'Keduanya',
      reminderTargets: [],
      rekapPeriode: window.NT_API.currentPeriode(),
      settingsTab: 'santri',
      migrasiSource: '',
      migrasiReport: null
    }
  };

  // Update indikator kecepatan di Topbar secara real-time tanpa re-render halaman
  window.NT_API.onPerfChange(function (pf) {
    const pill = document.getElementById('perf-pill');
    if (pill) pill.textContent = pf.syncing > 0 ? '🔄 Menyimpan...' : ('⚡ ' + (pf.lastSource || 'Instan'));
  });

  function toast(msg, type) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast-' + type : '');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = '160ms';
      setTimeout(function () { el.remove(); }, 180);
    }, 2800);
  }

  function applySavedTheme() {
    if (localStorage.getItem(THEME_KEY) === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }

  function toggleTheme() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    renderApp();
  }

  function cloneData(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function hydrateAbsenDraft(tanggal) {
    state.ui.absenTanggal = tanggal;
    const draft = {};
    const existing = (state.data && state.data.absensi) || [];
    const santriAktif = (state.data && state.data.santri || []).filter(function (s) { return s.aktif; });
    santriAktif.forEach(function (s) {
      const rec = existing.find(function (a) { return a.tanggal === tanggal && a.santriId === s.id; });
      draft[s.id] = rec ? rec.status : 'H';
    });
    state.ui.absenDraft = draft;
  }

  function setDataPayload(payload, forceRender) {
    const nextHash = window.NT_API.quickHash(payload);
    const changed = nextHash !== state.dataHash;
    state.data = payload;
    state.dataHash = nextHash;
    state.lastSyncTs = Date.now();
    if (payload.user) state.user = payload.user;
    window.NT_API.saveCachedBootstrap(payload);

    hydrateAbsenDraft(state.ui.absenTanggal);
    if (!state.ui.selectedEpisodeId && payload.episodes && payload.episodes.length) {
      const active = payload.episodes.find(function (e) { return e.status === 'Berjalan'; }) || payload.episodes[0];
      state.ui.selectedEpisodeId = active.id;
    }
    if (!state.ui.jurnalForm.episodeId && payload.episodes && payload.episodes.length) {
      const active = payload.episodes.find(function (e) { return e.status === 'Berjalan'; }) || payload.episodes[0];
      state.ui.jurnalForm.episodeId = active.id;
      state.ui.jurnalForm.episodeJudul = active.kode + ': ' + active.judul;
    }
    if (changed || forceRender) renderApp();
  }

  /**
   * Helper Optimistic Mutation (0ms UI Update + Background Sync + Rollback Aman)
   */
  async function runOptimistic(mutatorFn, action, payload, successToast) {
    const snapshot = cloneData(state.data);
    mutatorFn(state.data);
    state.dataHash = window.NT_API.quickHash(state.data);
    window.NT_API.saveCachedBootstrap(state.data);
    renderApp();
    if (successToast) toast(successToast, 'success');

    const res = await window.NT_API.request(action, payload, { isWrite: true });
    if (!res || !res.success) {
      // Rollback ke snapshot sebelum mutasi jika server menolak
      state.data = snapshot;
      state.dataHash = window.NT_API.quickHash(snapshot);
      window.NT_API.saveCachedBootstrap(snapshot);
      hydrateAbsenDraft(state.ui.absenTanggal);
      renderApp();
      toast((res && res.message) || 'Gagal menyimpan ke server, perubahan dibatalkan.', 'error');
      return null;
    }
    return res;
  }

  async function refreshBootstrap(silent) {
    const res = await window.NT_API.request('bootstrap', {});
    if (res && res.success && res.data) {
      setDataPayload(res.data, false);
      if (!silent) toast('Data terbaru berhasil disinkronkan.', 'success');
    } else if (res && res.code === 'UNAUTHORIZED') {
      showLogin('Sesi berakhir. Silakan masukkan PIN kembali.');
    } else if (!silent) {
      toast((res && res.message) || 'Gagal menyinkronkan data.', 'error');
    }
  }

  // ==========================================================================
  // LOGIN & ROUTING INSTAN (0ms TANPA DELAY)
  // ==========================================================================
  function showLogin(errorMsg) {
    document.getElementById('app-shell').hidden = true;
    document.getElementById('verify-view').hidden = true;
    const lv = document.getElementById('login-view');
    lv.hidden = false;
    lv.innerHTML = window.NT_VIEWS.renderLogin(window.NT_API.isDemoMode(), errorMsg);
    bindLoginPinEvents();
  }

  function bindLoginPinEvents() {
    const inputs = Array.from(document.querySelectorAll('.pin-input'));
    if (inputs[0]) inputs[0].focus();

    async function triggerPinSubmit() {
      const pin = inputs.map(function (i) { return i.value; }).join('');
      if (pin.length < 6) {
        const msg = 'Masukkan lengkap 6 digit angka PIN (baru terisi ' + pin.length + ' digit).';
        toast(msg, 'error');
        showLogin(msg);
        return;
      }
      await submitLoginPin(pin);
    }

    inputs.forEach(function (inp, idx) {
      inp.addEventListener('input', function () {
        inp.value = inp.value.replace(/[^\d]/g, '').slice(0, 1);
        if (inp.value && idx < inputs.length - 1) inputs[idx + 1].focus();
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && !inp.value && idx > 0) inputs[idx - 1].focus();
        if (e.key === 'Enter') { e.preventDefault(); triggerPinSubmit(); }
      });
      inp.addEventListener('paste', function (e) {
        e.preventDefault();
        const txt = (e.clipboardData || window.clipboardData).getData('text').replace(/[^\d]/g, '').slice(0, 6);
        txt.split('').forEach(function (ch, i) { if (inputs[i]) inputs[i].value = ch; });
        if (txt.length === 6) triggerPinSubmit();
      });
    });

    const vis = document.getElementById('toggle-pin-vis');
    if (vis) {
      vis.addEventListener('change', function () {
        inputs.forEach(function (inp) { inp.type = vis.checked ? 'text' : 'password'; });
      });
    }

    const btn = document.getElementById('btn-login-pin');
    if (btn) btn.addEventListener('click', triggerPinSubmit);

    const form = document.getElementById('pin-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        triggerPinSubmit();
      });
    }
  }

  async function submitLoginPin(pin) {
    const btn = document.getElementById('btn-login-pin');
    if (btn) { btn.disabled = true; btn.textContent = 'Menghubungkan ke server...'; }
    const res = await window.NT_API.request('auth.loginPin', { pin: pin });
    if (res && res.success) {
      window.NT_API.saveSession(res.token, res.user);
      state.user = res.user;
      document.getElementById('login-view').hidden = true;
      document.getElementById('verify-view').hidden = true;
      document.getElementById('app-shell').hidden = false;
      setDataPayload(res.data, true);
      navigate(getRouteFromHash() || 'dashboard', false);
      toast('Selamat datang, ' + res.user.nama + '!', 'success');
    } else {
      const errMsg = (res && res.message) || 'PIN salah atau gagal terhubung ke server.';
      toast(errMsg, 'error');
      showLogin(errMsg);
    }
  }

  function getRouteFromHash() {
    const m = (window.location.hash || '').match(/^#\/([a-z]+)/);
    return m ? m[1] : '';
  }

  function canAccessRoute(route) {
    const role = state.user ? state.user.role : 'staf';
    return role === 'admin' || ['dashboard', 'absensi', 'jurnal'].indexOf(route) !== -1;
  }

  function navigate(route, pushHash) {
    if (!canAccessRoute(route)) {
      toast('Menu tersebut khusus Admin (Pengajar).', 'error');
      route = 'dashboard';
    }
    state.route = route;
    if (pushHash !== false) {
      const targetHash = '#/' + route;
      if (window.location.hash !== targetHash) history.replaceState(null, '', targetHash);
    }
    renderApp();
    window.scrollTo(0, 0); // Instan 0ms tanpa jeda animasi scroll
  }

  function renderApp() {
    if (!state.data || !state.user) return;
    document.getElementById('sidebar').innerHTML = window.NT_VIEWS.renderSidebar(state);
    document.getElementById('topbar').innerHTML = window.NT_VIEWS.renderTopbar(state);
    document.getElementById('bottom-nav').innerHTML = window.NT_VIEWS.renderBottomNav(state);

    const demoBanner = document.getElementById('demo-banner');
    if (window.NT_API.isDemoMode()) {
      demoBanner.hidden = false;
      demoBanner.innerHTML = '<span><strong>Mode Demo Lokal (0ms Instan):</strong> Perubahan tersimpan di browser Anda. Isi <code>GAS_URL</code> di <code>js/config.js</code> saat siap online ke Google Sheets.</span>'
        + '<span class="pill-badge">Role: ' + (state.user.role === 'admin' ? 'Admin' : 'Staf') + '</span>';
    } else {
      demoBanner.hidden = true;
    }

    const main = document.getElementById('page-content');
    switch (state.route) {
      case 'dashboard': main.innerHTML = window.NT_VIEWS.renderDashboard(state); break;
      case 'absensi':   main.innerHTML = window.NT_VIEWS.renderAbsensi(state); break;
      case 'jurnal':    main.innerHTML = window.NT_VIEWS.renderJurnal(state); break;
      case 'kelas':     main.innerHTML = window.NT_VIEWS.renderKelas(state); break;
      case 'penilaian': main.innerHTML = window.NT_VIEWS.renderPenilaian(state); break;
      case 'tagihan':   main.innerHTML = window.NT_VIEWS.renderTagihan(state); break;
      case 'rekap':     main.innerHTML = window.NT_VIEWS.renderRekap(state); break;
      case 'pengaturan':main.innerHTML = window.NT_VIEWS.renderPengaturan(state); break;
      default:          main.innerHTML = window.NT_VIEWS.renderDashboard(state);
    }
  }

  function openModal(html) { document.getElementById('modal-root').innerHTML = html; }
  function closeModal() { document.getElementById('modal-root').innerHTML = ''; }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Berhasil disalin ke clipboard!', 'success');
      }).catch(function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
    toast('Berhasil disalin ke clipboard!', 'success');
  }

  function exportRekapCsv() {
    const m = window.NT_VIEWS.buildRekapMetrics(state);
    const lines = ['Nama Santri,Kelas,Hadir,Izin,Alpa,Episode Selesai,Status Kas'];
    m.rows.forEach(function (r) {
      lines.push(['"' + String(r.santri.nama).replace(/"/g, '""') + '"', '"' + String(r.santri.kelas || '').replace(/"/g, '""') + '"', r.hadir, r.izin, r.alpa, r.epDone, '"' + r.statusKas + '"'].join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'Rekap_NgajiTrack_' + m.ym + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    toast('File Excel (CSV) berhasil diunduh.', 'success');
  }

  // ==========================================================================
  // EVENT DELEGATION GLOBAL (SEMUA KLIK 0ms INSTAN)
  // ==========================================================================
  document.addEventListener('click', async function (e) {
    const target = e.target.closest('[data-nav], [data-action], [data-absen-sid], [data-nilai-jenis], [data-nilai-scale], [data-tgh-filter], [data-settings-tab], [data-rem-channel], [data-close-modal]');
    if (!target) return;

    if (target.dataset.closeModal === 'backdrop' && e.target === target) { closeModal(); return; }

    if (target.dataset.nav) {
      if (target.dataset.closeDrawer) document.getElementById('mobile-drawer').hidden = true;
      navigate(target.dataset.nav);
      return;
    }

    if (target.dataset.absenSid) {
      state.ui.absenDraft[target.dataset.absenSid] = target.dataset.absenSt;
      renderApp();
      return;
    }

    if (target.dataset.nilaiJenis) {
      state.ui.nilaiForm.jenis = target.dataset.nilaiJenis;
      renderApp();
      return;
    }
    if (target.dataset.nilaiScale) {
      state.ui.nilaiForm[target.dataset.nilaiScale] = Number(target.dataset.val);
      renderApp();
      return;
    }

    if (target.dataset.tghFilter) {
      state.ui.tagihanFilter = target.dataset.tghFilter;
      state.ui.tagihanSelected = [];
      renderApp();
      return;
    }

    if (target.dataset.settingsTab) {
      state.ui.settingsTab = target.dataset.settingsTab;
      renderApp();
      return;
    }

    if (target.dataset.remChannel) {
      state.ui.reminderChannel = target.dataset.remChannel;
      openModal(window.NT_VIEWS.renderReminderModal(state, state.ui.reminderTargets));
      return;
    }

    const action = target.dataset.action;
    if (!action) return;

    switch (action) {
      case 'demo-fill':
        await submitLoginPin(target.dataset.pin);
        break;

      case 'lupa-pin':
        toast('Untuk mereset PIN produksi, jalankan resetPinAdmin() di editor Google Apps Script.', 'info');
        break;

      case 'toggle-theme':
        toggleTheme();
        break;

      case 'open-drawer': {
        const dr = document.getElementById('mobile-drawer');
        dr.innerHTML = window.NT_VIEWS.renderMobileDrawer(state);
        dr.hidden = false;
        break;
      }
      case 'close-drawer':
        document.getElementById('mobile-drawer').hidden = true;
        break;

      case 'close-modal':
        closeModal();
        break;

      case 'open-profile':
        openModal(window.NT_VIEWS.renderProfileModal(state));
        break;

      case 'sync-now':
        closeModal();
        await refreshBootstrap(false);
        break;

      case 'logout':
        closeModal();
        window.NT_API.clearSession();
        state.user = null;
        showLogin('');
        toast('Anda telah keluar dari sesi.', 'info');
        break;

      case 'install-pwa':
        if (state.installPrompt) {
          state.installPrompt.prompt();
          await state.installPrompt.userChoice;
          state.installPrompt = null;
          renderApp();
        }
        break;

      case 'absen-all-hadir':
        Object.keys(state.ui.absenDraft).forEach(function (k) { state.ui.absenDraft[k] = 'H'; });
        renderApp();
        toast('Semua santri ditandai Hadir.', 'info');
        break;

      case 'absen-save': {
        const tgl = state.ui.absenTanggal;
        const items = Object.keys(state.ui.absenDraft).map(function (sid) {
          return { santriId: sid, status: state.ui.absenDraft[sid] };
        });
        await runOptimistic(function (d) {
          items.forEach(function (it) {
            const ex = d.absensi.find(function (a) { return a.tanggal === tgl && a.santriId === it.santriId; });
            if (ex) ex.status = it.status;
            else d.absensi.push({ id: 'ABS-OPT-' + it.santriId, tanggal: tgl, santriId: it.santriId, status: it.status, catatan: '' });
          });
        }, 'absensi.saveBatch', { tanggal: tgl, items: items }, 'Absensi langsung tersimpan (' + items.length + ' santri)!');
        break;
      }

      case 'copy-jurnal-wa':
        copyToClipboard(window.NT_VIEWS.buildWaJournalText(state.ui.jurnalForm, state));
        break;

      case 'copy-text':
        copyToClipboard(target.dataset.copy || '');
        break;

      case 'save-jurnal': {
        const f = state.ui.jurnalForm;
        if (!String(f.materi || '').trim()) { toast('Isi ringkasan materi terlebih dahulu.', 'error'); break; }
        const ep = state.data.episodes.find(function (x) { return x.id === f.episodeId; });
        const tempId = 'JRN-' + Date.now();
        const item = {
          id: tempId, tempId: tempId, tanggal: f.tanggal, sesi: f.sesi,
          episodeId: f.episodeId, episodeJudul: ep ? (ep.kode + ': ' + ep.judul) : '',
          materi: f.materi.trim(), catatan: f.catatan || '',
          teksWa: window.NT_VIEWS.buildWaJournalText(f, state), dicatatOleh: state.user.nama
        };
        state.ui.jurnalForm.materi = '';
        state.ui.jurnalForm.catatan = '';
        await runOptimistic(function (d) { d.jurnal.unshift(item); }, 'jurnal.save', item, 'Jurnal mengajar tersimpan!');
        break;
      }

      case 'delete-jurnal': {
        const jid = target.dataset.id;
        await runOptimistic(function (d) {
          d.jurnal = d.jurnal.filter(function (j) { return j.id !== jid; });
        }, 'jurnal.delete', { id: jid }, 'Jurnal dihapus.');
        break;
      }

      case 'open-episode':
        state.ui.selectedEpisodeId = target.dataset.epId;
        state.ui.episodeChecklistDraft = null;
        navigate('kelas');
        break;

      case 'select-episode':
        state.ui.selectedEpisodeId = target.dataset.epId;
        state.ui.episodeChecklistDraft = null;
        renderApp();
        break;

      case 'save-ep-progress': {
        const epId = state.ui.selectedEpisodeId;
        const ids = Array.from(document.querySelectorAll('[data-ep-check]:checked')).map(function (b) { return b.dataset.epCheck; });
        const complete = target.dataset.complete === '1';
        state.ui.episodeChecklistDraft = null;
        await runOptimistic(function (d) {
          d.progres = d.progres.filter(function (p) { return p.episodeId !== epId; });
          d.santri.filter(function (s) { return s.aktif; }).forEach(function (s) {
            d.progres.push({ id: 'PRG-' + epId + '-' + s.id, episodeId: epId, santriId: s.id, selesai: ids.indexOf(s.id) !== -1, tanggalSelesai: window.NT_API.todayIso() });
          });
          if (complete) {
            const ep = d.episodes.find(function (e) { return e.id === epId; });
            if (ep) ep.status = 'Selesai';
            d.episodes.forEach(function (other) {
              if (other.prasyaratId === epId && other.status === 'Terkunci') other.status = 'Berjalan';
            });
          }
        }, 'progres.saveEpisode', { episodeId: epId, santriIdsSelesai: ids, tandaiEpisodeSelesai: complete }, complete ? 'Episode ditandai Selesai & episode berikutnya terbuka!' : 'Checklist santri tersimpan!');
        break;
      }

      case 'reset-nilai':
        state.ui.nilaiForm = { jenis: state.ui.nilaiForm.jenis, santriId: '', kelancaran: 5, tajwid: 5, nilaiKuis: '', catatan: '' };
        renderApp();
        break;

      case 'save-nilai': {
        const f = state.ui.nilaiForm;
        if (!f.santriId) { toast('Pilih santri terlebih dahulu.', 'error'); break; }
        if (f.jenis === 'Kuis' && (f.nilaiKuis === '' || Number(f.nilaiKuis) < 0 || Number(f.nilaiKuis) > 100)) {
          toast('Nilai kuis harus antara 0 sampai 100.', 'error'); break;
        }
        const tempId = 'NIL-' + Date.now();
        const rec = {
          id: tempId, tempId: tempId, tanggal: window.NT_API.todayIso(),
          santriId: f.santriId, jenis: f.jenis, kelancaran: Number(f.kelancaran || 0),
          tajwid: Number(f.tajwid || 0), nilaiKuis: Number(f.nilaiKuis || 0),
          catatan: f.catatan || '', dinilaiOleh: state.user.nama
        };
        state.ui.nilaiForm.catatan = '';
        state.ui.nilaiForm.nilaiKuis = '';
        await runOptimistic(function (d) { d.nilai.unshift(rec); }, 'nilai.save', rec, 'Penilaian ' + rec.jenis + ' tersimpan!');
        break;
      }

      case 'generate-tagihan': {
        target.disabled = true;
        const res = await window.NT_API.request('tagihan.generateMonth', { periode: state.ui.tagihanPeriode }, { isWrite: true });
        if (res.success) { toast(res.message, 'success'); await refreshBootstrap(true); }
        else { toast(res.message, 'error'); target.disabled = false; }
        break;
      }

      case 'mark-paid': {
        const tid = target.dataset.tagihanId;
        const res = await runOptimistic(function (d) {
          const bill = d.tagihan.find(function (t) { return t.id === tid; });
          if (bill) { bill.status = 'Lunas'; bill.tanggalLunas = window.NT_API.todayIso(); bill.noKwitansi = bill.noKwitansi || 'MEMPROSES...'; }
        }, 'tagihan.markPaid', { tagihanId: tid, metode: 'Tunai/Transfer' }, 'Tagihan ditandai Lunas!');
        if (res && res.data && res.data.noKwitansi) {
          const bill = state.data.tagihan.find(function (t) { return t.id === tid; });
          if (bill) {
            bill.noKwitansi = res.data.noKwitansi;
            state.data.pembayaran.push({ id: 'PBY-' + Date.now(), tagihanId: tid, santriId: bill.santriId, jumlah: bill.jumlah, metode: 'Tunai/Transfer', tanggalBayar: window.NT_API.todayIso(), noKwitansi: res.data.noKwitansi, verifKode: res.data.verifKode || '' });
            window.NT_API.saveCachedBootstrap(state.data);
            renderApp();
          }
        }
        break;
      }

      case 'cancel-tagihan': {
        const tid = target.dataset.tagihanId;
        await runOptimistic(function (d) {
          d.tagihan = d.tagihan.filter(function (t) { return t.id !== tid; });
        }, 'tagihan.cancel', { tagihanId: tid }, 'Tagihan belum lunas dibatalkan.');
        break;
      }

      case 'open-kwitansi': {
        const tid = target.dataset.tagihanId;
        const bill = state.data.tagihan.find(function (t) { return t.id === tid; });
        if (!bill) break;
        const s = state.data.santri.find(function (x) { return x.id === bill.santriId; });
        const pby = state.data.pembayaran.find(function (p) { return p.tagihanId === bill.id; });
        openModal(window.NT_VIEWS.renderKwitansiModal(bill, s, pby, state.data.settings));
        break;
      }

      case 'open-rapor': {
        const sid = target.dataset.santriId;
        const s = state.data.santri.find(function (x) { return x.id === sid; });
        if (!s) break;
        const ym = state.ui.rekapPeriode || window.NT_API.currentPeriode();
        const linkRes = await window.NT_API.request('rapor.createLink', { santriId: sid, periode: ym });
        const kode = (linkRes && linkRes.success && linkRes.data) ? linkRes.data.kode : 'DEMO';
        const shareUrl = window.location.origin + window.location.pathname + '#rapor=' + encodeURIComponent(kode);
        openModal(window.NT_VIEWS.renderRaporModal(s, ym, state, shareUrl));
        break;
      }

      case 'open-reminder': {
        const bill = state.data.tagihan.find(function (t) { return t.id === target.dataset.tagihanId; });
        if (!bill) break;
        const s = state.data.santri.find(function (x) { return x.id === bill.santriId; }) || {};
        state.ui.reminderTargets = [{ santriId: bill.santriId, tagihanId: bill.id, nama: s.nama || 'Santri', nominal: bill.jumlah, jatuhTempo: bill.jatuhTempo, noWa: s.noWa || '', emailOrtu: s.emailOrtu || '' }];
        openModal(window.NT_VIEWS.renderReminderModal(state, state.ui.reminderTargets));
        break;
      }

      case 'open-bulk-reminder': {
        const ym = state.ui.tagihanPeriode;
        let list = state.data.tagihan.filter(function (t) { return t.periode === ym; });
        list = state.ui.tagihanSelected.length
          ? list.filter(function (t) { return state.ui.tagihanSelected.indexOf(t.id) !== -1; })
          : list.filter(function (t) { return t.status !== 'Lunas'; });
        if (!list.length) { toast('Tidak ada tagihan belum lunas untuk diingatkan.', 'info'); break; }
        state.ui.reminderTargets = list.map(function (bill) {
          const s = state.data.santri.find(function (x) { return x.id === bill.santriId; }) || {};
          return { santriId: bill.santriId, tagihanId: bill.id, nama: s.nama || 'Santri', nominal: bill.jumlah, jatuhTempo: bill.jatuhTempo, noWa: s.noWa || '', emailOrtu: s.emailOrtu || '' };
        });
        openModal(window.NT_VIEWS.renderReminderModal(state, state.ui.reminderTargets));
        break;
      }

      case 'submit-reminder': {
        const pesanEl = document.getElementById('rem-msg');
        const pesan = pesanEl ? pesanEl.value : '';
        closeModal();
        toast('Pengingat dikirim ke antrean non-blocking...', 'success');
        const res = await window.NT_API.request('notif.sendReminder', {
          kanal: state.ui.reminderChannel, pesan: pesan, targets: state.ui.reminderTargets, jenis: 'MANUAL'
        }, { isWrite: true });
        if (res.success) toast(res.message, 'success');
        else toast(res.message, 'error');
        break;
      }

      case 'export-excel': exportRekapCsv(); break;
      case 'export-pdf': window.print(); break;

      case 'open-santri-modal': {
        const s = target.dataset.santriId ? state.data.santri.find(function (x) { return x.id === target.dataset.santriId; }) : null;
        openModal(window.NT_VIEWS.renderSantriModal(s));
        break;
      }

      case 'open-episode-modal': {
        const ep = target.dataset.epId ? state.data.episodes.find(function (x) { return x.id === target.dataset.epId; }) : null;
        openModal(window.NT_VIEWS.renderEpisodeModal(ep, state.data.episodes));
        break;
      }

      case 'delete-episode': {
        const eid = target.dataset.epId;
        await runOptimistic(function (d) {
          d.episodes = d.episodes.filter(function (e) { return e.id !== eid; });
        }, 'episode.delete', { id: eid }, 'Episode dihapus.');
        break;
      }

      case 'delete-fonnte': {
        const res = await window.NT_API.request('settings.saveSecrets', { FONNTE_TOKEN: '__HAPUS__' }, { isWrite: true });
        if (res.success) { toast('Token Fonnte dihapus dari Script Properties.', 'success'); await refreshBootstrap(true); }
        else toast(res.message, 'error');
        break;
      }

      case 'migrasi-dryrun':
      case 'migrasi-execute': {
        const inp = document.getElementById('mig-src');
        state.ui.migrasiSource = inp ? inp.value.trim() : '';
        target.disabled = true;
        const isDry = action === 'migrasi-dryrun';
        const res = await window.NT_API.request(isDry ? 'migrasi.dryRun' : 'migrasi.execute', { sourceSpreadsheet: state.ui.migrasiSource }, { isWrite: !isDry });
        target.disabled = false;
        if (res.success) {
          state.ui.migrasiReport = res.data;
          toast(res.message, 'success');
          if (!isDry) await refreshBootstrap(true); else renderApp();
        } else {
          toast(res.message, 'error');
        }
        break;
      }

      case 'reset-demo':
        window.NT_API.resetDemo();
        state.ui.migrasiReport = null;
        await refreshBootstrap(true);
        toast('Data Demo dikembalikan ke kondisi awal.', 'success');
        break;

      case 'seed-sample-data': {
        target.disabled = true;
        target.textContent = 'Mengisi data ke Google Sheets...';
        try {
          const today = window.NT_API.todayIso();
          const ym = window.NT_API.currentPeriode();
          const sampleSantri = [
            { nama: 'Ahmad Fauzan', kelas: 'Kelas Sore', level: 'Iqra 4 · Hal. 12', noWa: '6281234567890', emailOrtu: 'budi.santoso@email.com', namaOrtu: 'Bpk. Budi Santoso', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Siti Aisyah', kelas: 'Kelas Sore', level: 'Juz 30 · An-Naba 1-15', noWa: '6281398765432', emailOrtu: 'ratna.wijaya@email.com', namaOrtu: 'Ibu Ratna Wijaya', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Muhammad Rizky', kelas: 'Kelas Sore', level: 'Iqra 3 · Hal. 24', noWa: '6285711223344', emailOrtu: 'hendra.kusuma@email.com', namaOrtu: 'Bpk. Hendra Kusuma', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Nadia Fatimah', kelas: 'Kelas Sore', level: 'Juz 30 · Al-Mulk 1-10', noWa: '6282155667788', emailOrtu: 'dewi.lestari@email.com', namaOrtu: 'Ibu Dewi Lestari', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Bagas Pratama', kelas: 'Kelas Sore', level: 'Iqra 5 · Hal. 08', noWa: '6281944332211', emailOrtu: 'agus.setiawan@email.com', namaOrtu: 'Bpk. Agus Setiawan', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Dina Kusuma', kelas: 'Kelas Sore', level: 'Iqra 2 · Hal. 19', noWa: '6281277889900', emailOrtu: 'sri.rahayu@email.com', namaOrtu: 'Ibu Sri Rahayu', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Zaki Hakim', kelas: 'Kelas Sore', level: 'Juz 30 · An-Naziat 1-20', noWa: '6281566778899', emailOrtu: 'irfan.hakim@email.com', namaOrtu: 'Bpk. Irfan Hakim', potonganTipe: '', potonganNilai: 0 },
            { nama: 'Umar Al-Faruq', kelas: 'Kelas Sore', level: 'Iqra 4 · Hal. 05', noWa: '6281344556677', emailOrtu: 'faruq.family@email.com', namaOrtu: 'Bpk. Ahmad Faruq', potonganTipe: 'NOMINAL', potonganNilai: 50000 }
          ];
          const sids = [];
          for (let i = 0; i < sampleSantri.length; i++) {
            const sr = await window.NT_API.request('santri.save', sampleSantri[i], { isWrite: true });
            if (sr && sr.data && sr.data.id) sids.push(sr.data.id);
          }

          if (state.data.episodes.length === 0) {
            const sampleEps = [
              { urutan: 1, kode: 'Ep. 1', judul: 'Makhraj Huruf Hijaiyah', deskripsi: 'Pengenalan tempat keluarnya huruf hijaiyah dasar dan latihan pelafalan.', status: 'Selesai', materi: [{ tipe: 'PDF', judul: 'Modul_Makhraj_Dasar.pdf', info: 'PDF · 1.1 MB', url: 'https://drive.google.com' }] },
              { urutan: 2, kode: 'Ep. 2', judul: 'Hukum Nun Sukun & Tanwin', deskripsi: 'Mempelajari Idzhar, Idgham, Iqlab, dan Ikhfa beserta praktik ayat pendek.', status: 'Selesai', materi: [{ tipe: 'PDF', judul: 'Ringkasan_Nun_Sukun.pdf', info: 'PDF · 920 KB', url: 'https://drive.google.com' }] },
              { urutan: 3, kode: 'Ep. 3', judul: "Mad Thabi'i", deskripsi: "Pengenalan panjang bacaan 2 harakat pada huruf Alif, Wawu, dan Ya' sukun.", status: 'Berjalan', materi: [{ tipe: 'PDF', judul: 'Modul_Mad_Thabii.pdf', info: 'PDF · 1.2 MB', url: 'https://drive.google.com' }] },
              { urutan: 4, kode: 'Ep. 4', judul: 'Qalqalah', deskripsi: 'Mempelajari 5 huruf Qalqalah (Sughra & Kubra) pada Juz 30.', status: 'Terkunci', materi: [{ tipe: 'PDF', judul: 'Modul_Qalqalah.pdf', info: 'PDF · 840 KB', url: 'https://drive.google.com' }] }
            ];
            for (let j = 0; j < sampleEps.length; j++) {
              await window.NT_API.request('episode.save', sampleEps[j], { isWrite: true });
            }
          }

          await refreshBootstrap(true);
          const allSids = sids.length ? sids : state.data.santri.map(function (s) { return s.id; });
          const eps = state.data.episodes;
          if (eps[0] && allSids.length) {
            await window.NT_API.request('progres.saveEpisode', { episodeId: eps[0].id, santriIdsSelesai: allSids, tandaiEpisodeSelesai: true }, { isWrite: true });
          }
          if (eps[2] && allSids.length) {
            await window.NT_API.request('progres.saveEpisode', { episodeId: eps[2].id, santriIdsSelesai: allSids.slice(0, 5), tandaiEpisodeSelesai: false }, { isWrite: true });
          }

          if (allSids.length) {
            await window.NT_API.request('absensi.saveBatch', {
              tanggal: today,
              items: allSids.map(function (id, idx) {
                return { santriId: id, status: idx === 2 ? 'I' : (idx === 5 ? 'A' : 'H') };
              })
            }, { isWrite: true });

            await window.NT_API.request('jurnal.save', {
              tanggal: today,
              sesi: 'Sesi Sore 1 (15:30 - 16:45)',
              episodeId: eps[2] ? eps[2].id : (eps[0] ? eps[0].id : ''),
              episodeJudul: eps[2] ? (eps[2].kode + ': ' + eps[2].judul) : "Ep. 3: Mad Thabi'i",
              materi: "Pengenalan panjang bacaan 2 harakat (Mad Thabi'i) & praktik bacaan surat Al-Ma'un.",
              catatan: '6 santri hadir, 1 izin, 1 alpa.'
            }, { isWrite: true });

            await window.NT_API.request('nilai.save', { tanggal: today, santriId: allSids[0], jenis: 'Setoran', kelancaran: 5, tajwid: 4, catatan: 'Bacaan lancar, mad konsisten 2 harakat.' }, { isWrite: true });
            if (allSids[1]) await window.NT_API.request('nilai.save', { tanggal: today, santriId: allSids[1], jenis: 'Setoran', kelancaran: 5, tajwid: 5, catatan: 'Hafalan An-Naba 1-15 mutqin.' }, { isWrite: true });
            if (allSids[2]) await window.NT_API.request('nilai.save', { tanggal: today, santriId: allSids[2], jenis: 'Kuis', nilaiKuis: 85, catatan: 'Paham hukum nun sukun.' }, { isWrite: true });
          }

          await window.NT_API.request('tagihan.generateMonth', { periode: ym }, { isWrite: true });
          await refreshBootstrap(true);
          const unpaidBills = state.data.tagihan.filter(function (t) { return t.periode === ym && t.status !== 'Lunas'; });
          for (let k = 0; k < Math.min(4, unpaidBills.length); k++) {
            await window.NT_API.request('tagihan.markPaid', { tagihanId: unpaidBills[k].id, metode: k % 2 === 0 ? 'Transfer' : 'Tunai' }, { isWrite: true });
          }

          await refreshBootstrap(true);
          toast('Contoh data lengkap berhasil diisi ke Google Sheets!', 'success');
        } catch (err) {
          toast('Gagal mengisi contoh data: ' + err.message, 'error');
          target.disabled = false;
          target.textContent = 'Isi Contoh Data Sekarang';
        }
        break;
      }
    }
  });

  // ==========================================================================
  // INPUT & SURGICAL SEARCH TANPA KEHILANGAN FOKUS KURSOR
  // ==========================================================================
  document.addEventListener('input', function (e) {
    const t = e.target;
    if (t.dataset.jrnField) {
      state.ui.jurnalForm[t.dataset.jrnField] = t.value;
      const prev = document.getElementById('jrn-wa-preview');
      if (prev) prev.textContent = window.NT_VIEWS.buildWaJournalText(state.ui.jurnalForm, state);
      return;
    }
    if (t.dataset.nilaiField) {
      state.ui.nilaiForm[t.dataset.nilaiField] = t.value;
      return;
    }
    if (t.id === 'mig-src') {
      state.ui.migrasiSource = t.value;
      return;
    }
    if (t.id === 'tgh-search') {
      state.ui.tagihanSearch = t.value;
      const tbody = document.getElementById('tgh-tbody');
      if (tbody) tbody.innerHTML = window.NT_VIEWS.renderTagihanRowsHtml(state); // Update baris tabel saja (0ms, fokus input aman!)
      return;
    }
    if (t.id === 'kelas-search') {
      state.ui.kelasSearch = t.value;
      const pos = t.selectionStart;
      renderApp();
      const el = document.getElementById('kelas-search');
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    }
  });

  document.addEventListener('change', async function (e) {
    const t = e.target;
    if (t.id === 'absen-tanggal') { hydrateAbsenDraft(t.value); renderApp(); return; }
    if (t.dataset.jrnField) {
      state.ui.jurnalForm[t.dataset.jrnField] = t.value;
      const prev = document.getElementById('jrn-wa-preview');
      if (prev) prev.textContent = window.NT_VIEWS.buildWaJournalText(state.ui.jurnalForm, state);
      return;
    }
    if (t.dataset.epCheck) {
      const ids = Array.from(document.querySelectorAll('[data-ep-check]:checked')).map(function (b) { return b.dataset.epCheck; });
      state.ui.episodeChecklistDraft = { episodeId: state.ui.selectedEpisodeId, ids: ids };
      renderApp();
      return;
    }
    if (t.id === 'tgh-periode') { state.ui.tagihanPeriode = t.value; state.ui.tagihanSelected = []; renderApp(); return; }
    if (t.id === 'rkp-periode') { state.ui.rekapPeriode = t.value; renderApp(); return; }
    if (t.id === 'tgh-check-all') {
      const boxes = Array.from(document.querySelectorAll('[data-tgh-check]'));
      state.ui.tagihanSelected = t.checked ? boxes.map(function (b) { return b.dataset.tghCheck; }) : [];
      renderApp();
      return;
    }
    if (t.dataset.tghCheck) {
      const set = new Set(state.ui.tagihanSelected);
      if (t.checked) set.add(t.dataset.tghCheck); else set.delete(t.dataset.tghCheck);
      state.ui.tagihanSelected = Array.from(set);
      renderApp();
      return;
    }
    if (t.dataset.toggleSantri) {
      const sid = t.dataset.toggleSantri;
      const checked = t.checked;
      await runOptimistic(function (d) {
        const s = d.santri.find(function (x) { return x.id === sid; });
        if (s) s.aktif = checked;
      }, 'santri.toggleActive', { id: sid, aktif: checked }, 'Status santri diperbarui.');
    }
  });

  // ==========================================================================
  // FORM SUBMIT HANDLERS
  // ==========================================================================
  document.addEventListener('submit', async function (e) {
    const f = e.target;
    if (!f || !f.id || f.id === 'pin-form') return;
    e.preventDefault();
    const fd = new FormData(f);

    if (f.id === 'form-santri') {
      const res = await window.NT_API.request('santri.save', {
        id: fd.get('id'), nama: fd.get('nama'), kelas: fd.get('kelas'),
        level: fd.get('level'), namaOrtu: fd.get('namaOrtu'),
        noWa: fd.get('noWa'), emailOrtu: fd.get('emailOrtu'),
        potonganTipe: fd.get('potonganTipe'), potonganNilai: Number(fd.get('potonganNilai') || 0),
        optOutWa: !!f.querySelector('[name="optOutWa"]').checked
      }, { isWrite: true });
      if (res.success) { closeModal(); toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-episode') {
      const matJudul = String(fd.get('materiJudul') || '').trim();
      const matUrl = String(fd.get('materiUrl') || '').trim();
      const materi = matJudul ? [{ tipe: matUrl.indexOf('youtu') !== -1 ? 'Link' : 'PDF', judul: matJudul, info: 'Lampiran Drive', url: matUrl || 'https://drive.google.com' }] : [];
      const res = await window.NT_API.request('episode.save', {
        id: fd.get('id'), kode: fd.get('kode'), urutan: Number(fd.get('urutan')),
        judul: fd.get('judul'), deskripsi: fd.get('deskripsi'),
        prasyaratId: fd.get('prasyaratId'), status: fd.get('status'), materi: materi
      }, { isWrite: true });
      if (res.success) { closeModal(); toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-settings-kas') {
      const res = await window.NT_API.request('settings.save', {
        namaLembaga: fd.get('namaLembaga'), namaKelasDefault: fd.get('namaKelasDefault'),
        nominalKas: Number(fd.get('nominalKas')), tanggalJatuhTempo: Number(fd.get('tanggalJatuhTempo'))
      }, { isWrite: true });
      if (res.success) { toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-settings-template') {
      const res = await window.NT_API.request('settings.save', {
        templatePengingat: fd.get('templatePengingat'), templateRekap: fd.get('templateRekap')
      }, { isWrite: true });
      if (res.success) { toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-settings-akun') {
      const res = await window.NT_API.request('settings.save', {
        namaUstadz: fd.get('namaUstadz'), namaStaf: fd.get('namaStaf')
      }, { isWrite: true });
      if (res.success) { toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-change-pin') {
      const res = await window.NT_API.request('settings.changePin', { targetRole: fd.get('targetRole'), pinBaru: fd.get('pinBaru') }, { isWrite: true });
      if (res.success) { f.reset(); toast(res.message, 'success'); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-settings-notif') {
      const res = await window.NT_API.request('settings.save', {
        notifWaAktif: !!f.querySelector('[name="notifWaAktif"]').checked,
        notifEmailAktif: !!f.querySelector('[name="notifEmailAktif"]').checked
      }, { isWrite: true });
      if (res.success) { toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-save-fonnte') {
      const tok = String(fd.get('token') || '').trim();
      if (!tok) { toast('Masukkan token Fonnte terlebih dahulu.', 'info'); return; }
      const res = await window.NT_API.request('settings.saveSecrets', { FONNTE_TOKEN: tok }, { isWrite: true });
      if (res.success) { f.reset(); toast(res.message, 'success'); await refreshBootstrap(true); }
      else toast(res.message, 'error');
      return;
    }

    if (f.id === 'form-test-wa') {
      const res = await window.NT_API.request('notif.testWa', { noWa: fd.get('noWa') }, { isWrite: true });
      toast(res.message, res.success ? 'success' : 'error');
    }
  });

  document.getElementById('mobile-drawer').addEventListener('click', function (e) {
    if (e.target === this) this.hidden = true;
  });

  // ==========================================================================
  // VERIFIKASI PUBLIK (#kwitansi=... & #rapor=...) + VISIBILITY SYNC
  // ==========================================================================
  async function handlePublicHash() {
    const kw = window.location.hash.match(/^#kwitansi=(.+)$/);
    if (kw) {
      document.getElementById('login-view').hidden = true;
      document.getElementById('app-shell').hidden = true;
      const vv = document.getElementById('verify-view');
      vv.hidden = false;
      vv.innerHTML = '<main class="login-card"><p>Memverifikasi keaslian kwitansi...</p></main>';
      const res = await window.NT_API.request('kwitansi.verify', { kode: decodeURIComponent(kw[1]) });
      vv.innerHTML = window.NT_VIEWS.renderVerifyReceipt(res);
      return true;
    }
    const rp = window.location.hash.match(/^#rapor=(.+)$/);
    if (rp) {
      document.getElementById('login-view').hidden = true;
      document.getElementById('app-shell').hidden = true;
      const vv = document.getElementById('verify-view');
      vv.hidden = false;
      vv.innerHTML = '<main class="login-card"><p>Memuat rapor perkembangan santri...</p></main>';
      const res = await window.NT_API.request('rapor.verify', { kode: decodeURIComponent(rp[1]) });
      vv.innerHTML = window.NT_VIEWS.renderPublicRaporView(res);
      return true;
    }
    return false;
  }

  window.addEventListener('hashchange', async function () {
    if (await handlePublicHash()) return;
    if (state.user && state.data) {
      document.getElementById('verify-view').hidden = true;
      document.getElementById('app-shell').hidden = false;
      const r = getRouteFromHash() || 'dashboard';
      if (r !== state.route) navigate(r, false);
    }
  });

  // Refresh otomatis hemat kuota hanya saat tab kembali terlihat & cache > 60 detik (Scale Turbo 4.3)
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && state.user && !window.NT_API.isDemoMode()) {
      if (Date.now() - state.lastSyncTs > SWR_TTL_MS) refreshBootstrap(true);
    }
  });

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    state.installPrompt = e;
    renderApp();
  });

  if ('serviceWorker' in navigator && window.location.protocol.indexOf('http') === 0) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    });
  }

  async function init() {
    applySavedTheme();
    if (await handlePublicHash()) return;

    const sess = window.NT_API.getSession();
    if (!sess || !sess.token) { showLogin(''); return; }
    state.user = sess.user;

    // SWR: Render 0ms dari cache lokal seketika, lalu validasi latar belakang
    const cached = window.NT_API.getCachedBootstrap();
    if (cached && cached.data) {
      document.getElementById('login-view').hidden = true;
      document.getElementById('app-shell').hidden = false;
      setDataPayload(cached.data, true);
      navigate(getRouteFromHash() || 'dashboard', false);
      refreshBootstrap(true);
    } else {
      const res = await window.NT_API.request('bootstrap', {});
      if (res && res.success && res.data) {
        document.getElementById('login-view').hidden = true;
        document.getElementById('app-shell').hidden = false;
        setDataPayload(res.data, true);
        navigate(getRouteFromHash() || 'dashboard', false);
      } else {
        window.NT_API.clearSession();
        showLogin('');
      }
    }
  }

  init();
})();
