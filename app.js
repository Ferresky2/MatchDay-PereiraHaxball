/**
 * Generador MATCHDAY - Deportivo Pereira
 * - Fondo generado por código en canvas (identidad Pereira: amarillo, rojo, negro).
 * - Escudo principal + escudos por partido (local/visitante), con librería en localStorage.
 * - Carga rápida, edición/reordenación/eliminación, guardado de jornadas y exportación PNG robusta.
 */
(() => {
  'use strict';

  // --- DOM ---
  const canvas = document.getElementById('matchdayCanvas');
  const ctx = canvas.getContext('2d');
  const titleInput = document.getElementById('titleInput');
  const subtitleInput = document.getElementById('subtitleInput');
  const resolutionSelect = document.getElementById('resolutionSelect');
  const logoStatus = document.getElementById('logoStatus');
  const matchesList = document.getElementById('matchesList');
  const matchRowTemplate = document.getElementById('matchRowTemplate');
  const addMatchBtn = document.getElementById('addMatchBtn');
  const bulkInput = document.getElementById('bulkInput');
  const bulkReplaceBtn = document.getElementById('bulkReplaceBtn');
  const bulkAppendBtn = document.getElementById('bulkAppendBtn');
  const libraryUploadInput = document.getElementById('libraryUploadInput');
  const crestLibraryEl = document.getElementById('crestLibrary');
  const libraryCount = document.getElementById('libraryCount');
  const saveNameInput = document.getElementById('saveNameInput');
  const savedSelect = document.getElementById('savedSelect');
  const saveBtn = document.getElementById('saveBtn');
  const loadBtn = document.getElementById('loadBtn');
  const deleteSavedBtn = document.getElementById('deleteSavedBtn');
  const storageHint = document.getElementById('storageHint');
  const downloadBtn = document.getElementById('downloadBtn');
  const downloadStatus = document.getElementById('downloadStatus');
  const previewMeta = document.getElementById('previewMeta');

  const STORAGE_KEY = 'matchday-pereira-saves-v2';
  const LIBRARY_KEY = 'matchday-pereira-crests-v1';
  const LOGO_SRC = 'assets/LogoPereira.png';

  const COLORS = {
    yellow: '#F2C200', yellowLight: '#FFD84A', yellowDeep: '#D39B00',
    red: '#C8102E', redDeep: '#8F0B20',
    black: '#141414', charcoal: '#1F1F1F',
    white: '#FFFDF7', cream: '#FFF3CC'
  };

  // --- Estado ---
  const state = {
    title: 'MATCHDAY',
    subtitle: 'JORNADA 05',
    width: 1920,
    height: 1080,
    matches: [
      createMatch({ home: 'DEP. PEREIRA', away: 'RIVAL FC', time: '18:00', note: 'Hernán Ramírez Villegas' }),
      createMatch({ home: 'EQUIPO A', away: 'EQUIPO B', time: '20:10', note: 'Fecha 5' })
    ],
    logo: { img: new Image(), loaded: false, error: false },
    crestLibrary: loadLibrary(), // [{id,name,dataUrl}]
    imageCache: new Map() // dataUrl/src -> {img, loaded, error}
  };

  function createMatch(data = {}) {
    return {
      id: uid(),
      home: data.home || '',
      away: data.away || '',
      time: data.time || '',
      note: data.note || '',
      homeCrest: data.homeCrest || '', // dataURL o src
      awayCrest: data.awayCrest || ''
    };
  }
  function uid() { return 'm_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

  // --- Init ---
  init();
  function init() {
    bindEvents();
    loadLogo();
    syncControlsFromState();
    renderLibrary();
    renderMatchesList();
    refreshSavedSelect();
    render();
  }

  function bindEvents() {
    titleInput.addEventListener('input', (e) => { state.title = e.target.value; render(); });
    subtitleInput.addEventListener('input', (e) => { state.subtitle = e.target.value; render(); });
    resolutionSelect.addEventListener('change', onResolutionChange);
    addMatchBtn.addEventListener('click', onAddMatch);
    bulkReplaceBtn.addEventListener('click', () => applyBulk('replace'));
    bulkAppendBtn.addEventListener('click', () => applyBulk('append'));
    libraryUploadInput.addEventListener('change', onLibraryUpload);
    crestLibraryEl.addEventListener('click', onLibraryClick);
    saveBtn.addEventListener('click', saveCurrent);
    loadBtn.addEventListener('click', loadSelected);
    deleteSavedBtn.addEventListener('click', deleteSelected);
    downloadBtn.addEventListener('click', downloadPNG);
    matchesList.addEventListener('input', onMatchInput);
    matchesList.addEventListener('click', onMatchClick);
    matchesList.addEventListener('change', onMatchChange);
  }

  function onResolutionChange(e) {
    const [w, h] = e.target.value.split('x').map(Number);
    state.width = w; state.height = h;
    canvas.width = w; canvas.height = h;
    updatePreviewMeta();
    render();
  }
  function onAddMatch() {
    state.matches.push(createMatch());
    renderMatchesList(); render(); focusLastMatch();
  }

  function syncControlsFromState() {
    titleInput.value = state.title;
    subtitleInput.value = state.subtitle;
    resolutionSelect.value = `${state.width}x${state.height}`;
    canvas.width = state.width; canvas.height = state.height;
    updatePreviewMeta();
  }
  function updatePreviewMeta() { previewMeta.textContent = `${state.width} × ${state.height} · PNG`; }

  // --- Carga segura de escudo principal ---
  function loadLogo() {
    const img = state.logo.img;
    img.decoding = 'async';
    img.onload = () => { state.logo.loaded = true; state.logo.error = false; logoStatus.textContent = 'Escudo cargado: assets/LogoPereira.png'; logoStatus.className = 'inline-status ok'; render(); };
    img.onerror = () => { state.logo.loaded = false; state.logo.error = true; logoStatus.textContent = 'No se encontró el escudo principal. Se mostrará marcador.'; logoStatus.className = 'inline-status warn'; render(); };
    img.src = LOGO_SRC;
  }

  // --- Cache de imágenes (escudos) ---
  function getCachedImage(src) {
    if (!src) return null;
    if (state.imageCache.has(src)) return state.imageCache.get(src);
    const entry = { img: new Image(), loaded: false, error: false };
    entry.img.decoding = 'async';
    // data: URLs son same-origin; para http(s) intentamos anónimo para no contaminar exportación
    if (/^https?:\/\//i.test(src)) entry.img.crossOrigin = 'anonymous';
    entry.img.onload = () => { entry.loaded = true; entry.error = false; render(); };
    entry.img.onerror = () => { entry.loaded = false; entry.error = true; render(); };
    entry.img.src = src;
    state.imageCache.set(src, entry);
    return entry;
  }
  function ensureCrestLoaded(src) { if (src) getCachedImage(src); }

  // --- Librería de escudos (localStorage) ---
  function loadLibrary() {
    try {
      const raw = localStorage.getItem(LIBRARY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(x => x && x.id && x.dataUrl).slice(0, 60) : [];
    } catch { return []; }
  }
  function saveLibrary() {
    try { localStorage.setItem(LIBRARY_KEY, JSON.stringify(state.crestLibrary.slice(0, 60))); }
    catch { setHint('No se pudo guardar la librería (límite de almacenamiento).', 'error'); }
  }
  function renderLibrary() {
    crestLibraryEl.innerHTML = '';
    libraryCount.textContent = `${state.crestLibrary.length} escudo${state.crestLibrary.length === 1 ? '' : 's'}`;
    if (state.crestLibrary.length === 0) {
      crestLibraryEl.innerHTML = '<div class="library-empty">No hay escudos guardados. Sube uno para reutilizarlo.</div>';
      return;
    }
    state.crestLibrary.slice().reverse().forEach(item => {
      const div = document.createElement('div');
      div.className = 'library-item';
      div.innerHTML = `<button type="button" class="library-remove" data-lib-remove="${item.id}" title="Eliminar">×</button>
        <img src="${item.dataUrl}" alt="${escapeHtml(item.name)}"><div class="library-item-name">${escapeHtml(item.name)}</div>`;
      crestLibraryEl.appendChild(div);
    });
  }
  function onLibraryUpload(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (file) addFileToLibrary(file, () => setHint('Escudo agregado a la librería.', 'success'));
  }
  function onLibraryClick(e) {
    const btn = e.target.closest('[data-lib-remove]');
    if (!btn) return;
    const id = btn.getAttribute('data-lib-remove');
    state.crestLibrary = state.crestLibrary.filter(x => x.id !== id);
    saveLibrary(); renderLibrary(); updateAllCrestSelects();
    setHint('Escudo eliminado de la librería.', 'success');
  }
  function addFileToLibrary(file, cb) {
    readImageFile(file, (dataUrl, name) => {
      // Evitar duplicados exactos
      if (!state.crestLibrary.some(x => x.dataUrl === dataUrl)) {
        state.crestLibrary.push({ id: uid(), name: name || 'Escudo', dataUrl });
        saveLibrary(); renderLibrary(); updateAllCrestSelects();
      }
      if (cb) cb(dataUrl);
    });
  }

  function readImageFile(file, onDone) {
    if (!file || !file.type.startsWith('image/')) { setHint('Selecciona un archivo de imagen válido.', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      // Normalizar/redimensionar para ahorrar localStorage y asegurar dibujo limpio
      normalizeImageDataUrl(dataUrl, 512, (normalized) => onDone(normalized, cleanName(file.name)));
    };
    reader.onerror = () => setHint('No se pudo leer la imagen.', 'error');
    reader.readAsDataURL(file);
  }
  function cleanName(name) { return (name || 'Escudo').replace(/\.[^.]+$/, '').slice(0, 24) || 'Escudo'; }

  function normalizeImageDataUrl(src, maxSize, cb) {
    const img = new Image();
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const scale = Math.min(1, maxSize / Math.max(iw, ih));
      const w = Math.max(1, Math.round(iw * scale));
      const h = Math.max(1, Math.round(ih * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const cctx = c.getContext('2d');
      cctx.clearRect(0, 0, w, h);
      cctx.drawImage(img, 0, 0, w, h);
      // PNG preserva transparencia; ideal para escudos
      cb(c.toDataURL('image/png'));
    };
    img.onerror = () => cb(src); // fallback al original
    img.src = src;
  }

  // --- UI de partidos ---
  function renderMatchesList() {
    matchesList.innerHTML = '';
    state.matches.forEach((match, index) => {
      const frag = matchRowTemplate.content.cloneNode(true);
      const row = frag.querySelector('.match-row');
      row.dataset.id = match.id;
      row.querySelector('.match-index').textContent = `Partido ${index + 1}`;
      row.querySelector('[data-field="home"]').value = match.home;
      row.querySelector('[data-field="away"]').value = match.away;
      row.querySelector('[data-field="time"]').value = match.time;
      row.querySelector('[data-field="note"]').value = match.note;
      row.querySelector('.move-up').disabled = index === 0;
      row.querySelector('.move-down').disabled = index === state.matches.length - 1;
      populateCrestSelect(row.querySelector('[data-crest-select="home"]'), match.homeCrest);
      populateCrestSelect(row.querySelector('[data-crest-select="away"]'), match.awayCrest);
      updateCrestThumb(row, 'home', match.homeCrest, match.home);
      updateCrestThumb(row, 'away', match.awayCrest, match.away);
      matchesList.appendChild(frag);
    });
  }

  function populateCrestSelect(select, selectedValue) {
    const current = selectedValue || '';
    select.innerHTML = '<option value="">Librería…</option>';
    state.crestLibrary.forEach(item => {
      const opt = document.createElement('option');
      opt.value = item.dataUrl;
      opt.textContent = item.name;
      select.appendChild(opt);
    });
    // Si el escudo asignado no viene de la librería, conservar opción oculta
    if (current && !state.crestLibrary.some(x => x.dataUrl === current)) {
      const opt = document.createElement('option');
      opt.value = current;
      opt.textContent = 'Escudo asignado';
      opt.hidden = true;
      select.appendChild(opt);
    }
    select.value = current || '';
  }
  function updateAllCrestSelects() {
    matchesList.querySelectorAll('.match-row').forEach(row => {
      const id = row.dataset.id;
      const match = state.matches.find(m => m.id === id);
      if (!match) return;
      populateCrestSelect(row.querySelector('[data-crest-select="home"]'), match.homeCrest);
      populateCrestSelect(row.querySelector('[data-crest-select="away"]'), match.awayCrest);
    });
  }

  function updateCrestThumb(row, side, src, teamName) {
    const thumb = row.querySelector(`[data-thumb="${side}"]`);
    thumb.innerHTML = '';
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = 'Escudo';
      thumb.appendChild(img);
      ensureCrestLoaded(src);
    } else {
      const span = document.createElement('span');
      span.className = 'crest-thumb-fallback';
      span.textContent = getInitials(teamName, side === 'home' ? 'L' : 'V');
      thumb.appendChild(span);
    }
  }

  function onMatchInput(e) {
    const field = e.target.dataset.field;
    if (!field) return;
    const row = e.target.closest('.match-row');
    const match = state.matches.find(m => m.id === row.dataset.id);
    if (!match) return;
    match[field] = e.target.value;
    if (field === 'home') updateCrestThumb(row, 'home', match.homeCrest, match.home);
    if (field === 'away') updateCrestThumb(row, 'away', match.awayCrest, match.away);
    render();
  }

  function onMatchChange(e) {
    // Select de librería
    const selSide = e.target.getAttribute('data-crest-select');
    if (selSide) {
      const row = e.target.closest('.match-row');
      const match = state.matches.find(m => m.id === row.dataset.id);
      if (!match) return;
      const val = e.target.value;
      if (selSide === 'home') match.homeCrest = val; else match.awayCrest = val;
      updateCrestThumb(row, selSide, val, selSide === 'home' ? match.home : match.away);
      render();
      return;
    }
    // Upload de escudo
    const upSide = e.target.getAttribute('data-crest-upload');
    if (upSide) {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const row = e.target.closest('.match-row');
      const match = state.matches.find(m => m.id === row.dataset.id);
      if (!match) return;
      readImageFile(file, (dataUrl) => {
        if (upSide === 'home') match.homeCrest = dataUrl; else match.awayCrest = dataUrl;
        // También guardar en librería para reutilizar
        if (!state.crestLibrary.some(x => x.dataUrl === dataUrl)) {
          state.crestLibrary.push({ id: uid(), name: cleanName(file.name), dataUrl });
          saveLibrary(); renderLibrary(); updateAllCrestSelects();
        } else {
          updateAllCrestSelects();
        }
        updateCrestThumb(row, upSide, dataUrl, upSide === 'home' ? match.home : match.away);
        // Seleccionar en el select actual
        const sel = row.querySelector(`[data-crest-select="${upSide}"]`);
        if (sel) sel.value = dataUrl;
        render();
      });
    }
  }

  function onMatchClick(e) {
    const clearSide = e.target.getAttribute('data-crest-clear');
    if (clearSide) {
      const row = e.target.closest('.match-row');
      const match = state.matches.find(m => m.id === row.dataset.id);
      if (!match) return;
      if (clearSide === 'home') match.homeCrest = ''; else match.awayCrest = '';
      const sel = row.querySelector(`[data-crest-select="${clearSide}"]`);
      if (sel) sel.value = '';
      updateCrestThumb(row, clearSide, '', clearSide === 'home' ? match.home : match.away);
      render();
      return;
    }
    const btn = e.target.closest('button');
    if (!btn) return;
    const row = btn.closest('.match-row');
    if (!row) return;
    const id = row.dataset.id;
    const index = state.matches.findIndex(m => m.id === id);
    if (index < 0) return;
    if (btn.classList.contains('remove')) {
      state.matches.splice(index, 1);
      if (state.matches.length === 0) state.matches.push(createMatch());
      renderMatchesList(); render();
    } else if (btn.classList.contains('move-up') && index > 0) {
      swapMatches(index, index - 1);
    } else if (btn.classList.contains('move-down') && index < state.matches.length - 1) {
      swapMatches(index, index + 1);
    }
  }

  function swapMatches(a, b) {
    const t = state.matches[a]; state.matches[a] = state.matches[b]; state.matches[b] = t;
    renderMatchesList(); render();
  }
  function focusLastMatch() {
    const rows = matchesList.querySelectorAll('.match-row');
    const last = rows[rows.length - 1];
    if (last) last.querySelector('[data-field="home"]').focus();
  }

  // --- Carga rápida por texto ---
  function parseBulk(text) {
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(parseMatchLine);
  }
  function parseMatchLine(line) {
    let note = '', main = line;
    const pipeParts = line.split('|').map(s => s.trim()).filter(Boolean);
    if (pipeParts.length > 1) { main = pipeParts[0]; note = pipeParts.slice(1).join(' | '); }
    let time = '';
    const timeMatch = main.match(/(?:-|–|—)\s*(\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?)\s*$/);
    if (timeMatch) { time = timeMatch[1].trim(); main = main.slice(0, timeMatch.index).trim(); }
    else {
      const looseTime = main.match(/\b(\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?)\b\s*$/);
      if (looseTime) { time = looseTime[1].trim(); main = main.slice(0, looseTime.index).replace(/[-–—\s]+$/, '').trim(); }
    }
    let home = '', away = '';
    const vsSplit = main.split(/\s+vs\.?\s+|\s+v\s+|\s+-\s+|\s+–\s+|\s+—\s+/i);
    if (vsSplit.length >= 2) { home = vsSplit[0].trim(); away = vsSplit.slice(1).join(' - ').trim(); }
    else { home = main.trim(); }
    return createMatch({ home, away, time, note });
  }
  function applyBulk(mode) {
    const parsed = parseBulk(bulkInput.value);
    if (parsed.length === 0) { setHint('No se encontraron partidos para importar.', 'error'); return; }
    if (mode === 'replace') state.matches = parsed; else state.matches.push(...parsed);
    bulkInput.value = '';
    renderMatchesList(); render();
    setHint(`${parsed.length} partido(s) ${mode === 'replace' ? 'importados' : 'agregados'}.`, 'success');
  }

  // --- Jornadas guardadas ---
  function getSaves() {
    try {
      // Compatibilidad: intenta v2 y luego v1
      let raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) raw = localStorage.getItem('matchday-pereira-saves-v1');
      if (!raw) return [];
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p : [];
    } catch { return []; }
  }
  function setSaves(saves) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saves)); } catch { setHint('No se pudo guardar (límite de almacenamiento).', 'error'); } }
  function refreshSavedSelect(selectedId = '') {
    const saves = getSaves();
    savedSelect.innerHTML = '<option value="">Selecciona una jornada…</option>';
    saves.slice().sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0)).forEach(save => {
      const opt = document.createElement('option'); opt.value = save.id; opt.textContent = save.name; savedSelect.appendChild(opt);
    });
    if (selectedId) savedSelect.value = selectedId;
  }
  function saveCurrent() {
    const name = saveNameInput.value.trim() || `${state.title || 'MATCHDAY'} - ${state.subtitle || 'Sin nombre'}`.trim();
    const saves = getSaves();
    const existingId = savedSelect.value;
    const payload = { id: existingId || uid(), name, updatedAt: Date.now(), data: serializeState() };
    const idx = saves.findIndex(s => s.id === payload.id);
    if (idx >= 0) saves[idx] = payload; else saves.push(payload);
    setSaves(saves); saveNameInput.value = name; refreshSavedSelect(payload.id);
    setHint('Jornada guardada en localStorage.', 'success');
  }
  function loadSelected() {
    const id = savedSelect.value;
    if (!id) { setHint('Selecciona una jornada guardada.', 'error'); return; }
    const save = getSaves().find(s => s.id === id);
    if (!save) { setHint('No se pudo cargar la jornada.', 'error'); return; }
    applySerializedState(save.data);
    saveNameInput.value = save.name;
    syncControlsFromState(); renderMatchesList(); render();
    setHint('Jornada cargada.', 'success');
  }
  function deleteSelected() {
    const id = savedSelect.value;
    if (!id) { setHint('Selecciona una jornada para eliminar.', 'error'); return; }
    setSaves(getSaves().filter(s => s.id !== id));
    refreshSavedSelect();
    setHint('Jornada eliminada.', 'success');
  }
  function serializeState() {
    return {
      title: state.title, subtitle: state.subtitle, width: state.width, height: state.height,
      matches: state.matches.map(({ home, away, time, note, homeCrest, awayCrest }) => ({ home, away, time, note, homeCrest, awayCrest }))
    };
  }
  function applySerializedState(data) {
    if (!data || typeof data !== 'object') return;
    state.title = typeof data.title === 'string' ? data.title : state.title;
    state.subtitle = typeof data.subtitle === 'string' ? data.subtitle : state.subtitle;
    if (Number(data.width) && Number(data.height)) { state.width = Number(data.width); state.height = Number(data.height); }
    if (Array.isArray(data.matches) && data.matches.length) {
      state.matches = data.matches.map(m => createMatch(m));
      state.matches.forEach(m => { ensureCrestLoaded(m.homeCrest); ensureCrestLoaded(m.awayCrest); });
    }
  }

  function setHint(msg, type) {
    storageHint.textContent = msg;
    storageHint.className = 'hint' + (type ? ' ' + type : '');
    clearTimeout(setHint._t);
    setHint._t = setTimeout(() => { storageHint.textContent = 'Las jornadas se guardan solo en este navegador.'; storageHint.className = 'hint'; }, 3200);
  }
  function setDownloadStatus(msg, type) { downloadStatus.textContent = msg || ''; downloadStatus.className = 'status-msg' + (type ? ' ' + type : ''); }

  // --- Renderizado Canvas ---
  function render() {
    const w = state.width, h = state.height;
    ctx.clearRect(0, 0, w, h);
    drawBackground(w, h);
    drawDecorations(w, h);
    drawHeader(w, h);
    drawMatches(w, h);
    drawFooter(w, h);
  }

  function drawBackground(w, h) {
    const bg = ctx.createLinearGradient(0, 0, w * 0.2, h);
    bg.addColorStop(0, '#FFE06A');
    bg.addColorStop(0.35, COLORS.yellow);
    bg.addColorStop(0.7, COLORS.yellowDeep);
    bg.addColorStop(1, '#B97800');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Glow rojo suave para riqueza visual
    const glow = ctx.createRadialGradient(w * 0.85, h * 0.2, 10, w * 0.85, h * 0.2, w * 0.45);
    glow.addColorStop(0, 'rgba(200,16,46,0.18)');
    glow.addColorStop(1, 'rgba(200,16,46,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Textura diagonal sutil
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = Math.max(1, h * 0.0018);
    const step = w * 0.035;
    for (let x = -h; x < w + h; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + h * 0.35, h); ctx.stroke();
    }
    ctx.restore();
  }

  function drawDecorations(w, h) {
    ctx.save();
    // Panel superior oscuro angular
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.11); ctx.lineTo(0, h * 0.155);
    ctx.closePath();
    ctx.fillStyle = COLORS.black;
    ctx.fill();

    // Franja roja angular
    ctx.beginPath();
    ctx.moveTo(w * 0.18, 0); ctx.lineTo(w * 0.56, 0); ctx.lineTo(w * 0.5, h * 0.125); ctx.lineTo(w * 0.12, h * 0.17);
    ctx.closePath();
    ctx.fillStyle = COLORS.red;
    ctx.fill();

    // Panel inferior oscuro
    ctx.fillStyle = COLORS.black;
    ctx.fillRect(0, h * 0.955, w, h * 0.045);
    ctx.fillStyle = COLORS.redDeep;
    ctx.fillRect(0, h * 0.955, w, h * 0.008);

    // Acento geométrico derecha
    ctx.beginPath();
    ctx.moveTo(w * 0.78, h); ctx.lineTo(w, h); ctx.lineTo(w, h * 0.82); ctx.lineTo(w * 0.86, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(20,20,20,0.18)';
    ctx.fill();
    ctx.restore();
  }

  function drawHeader(w, h) {
    // Logo principal con margen seguro
    const logoBox = { x: w * 0.045, y: h * 0.04, w: w * 0.082, h: h * 0.16 };
    drawMainLogo(logoBox);

    // Eje central real del lienzo para título y badge
    const centerX = w / 2;
    const title = (state.title || 'MATCHDAY').toUpperCase();
    const subtitle = (state.subtitle || '').toUpperCase().trim();
    // Ancho máximo seguro para no chocar con el escudo a la izquierda
    const maxTitleW = w * 0.62;
    let titleSize = h * 0.105;
    titleSize = fitTextSize(title, '900', titleSize, maxTitleW, 'Arial Black, Arial, sans-serif', h * 0.055);

    // Posiciones verticales con margen respecto a la franja superior
    const titleY = h * 0.17;
    const subSize = clamp(titleSize * 0.27, h * 0.022, h * 0.038);
    const pillH = subSize * 2.05;
    const subtitleY = h * 0.235;

    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${titleSize}px "Arial Black", "Segoe UI", Arial, sans-serif`;
    // Título recto, color claro con contorno/sombra sutil para alto contraste
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = Math.max(2, titleSize * 0.06);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(1, titleSize * 0.03);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = Math.max(2, titleSize * 0.04);
    ctx.lineJoin = 'round';
    ctx.strokeText(title, centerX, titleY);
    ctx.fillStyle = '#FFF8DC';
    ctx.fillText(title, centerX, titleY);
    ctx.restore();

    // Subtítulo/badge en placa roja, mismo eje central
    if (subtitle) {
      ctx.save();
      ctx.font = `800 ${subSize}px "Segoe UI", Arial, sans-serif`;
      const textW = ctx.measureText(subtitle).width;
      const padX = subSize * 1.3;
      const pillW = Math.min(textW + padX * 2, w * 0.56);
      const pillX = centerX - pillW / 2;
      const pillY = subtitleY - pillH / 2;
      // sombra placa
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      roundedRectPath(ctx, pillX + 4, pillY + 4, pillW, pillH, pillH * 0.22); ctx.fill();
      roundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH * 0.22);
      const rg = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
      rg.addColorStop(0, COLORS.red); rg.addColorStop(1, COLORS.redDeep);
      ctx.fillStyle = rg; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = Math.max(1, h * 0.0012); ctx.stroke();
      ctx.fillStyle = COLORS.white; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(subtitle, centerX, subtitleY, pillW - padX);
      ctx.restore();
    }
  }

  function drawMainLogo(box) {
    ctx.save();
    // Placa con sombra para destacar escudo principal
    ctx.shadowColor = 'rgba(0,0,0,0.18)'; ctx.shadowBlur = box.h * 0.12; ctx.shadowOffsetY = box.h * 0.04;
    roundedRectPath(ctx, box.x - box.w * 0.12, box.y - box.h * 0.05, box.w * 1.24, box.h * 1.12, box.w * 0.12);
    ctx.fillStyle = 'rgba(255,253,247,0.28)'; ctx.fill();
    ctx.restore();
    ctx.save();
    roundedRectPath(ctx, box.x - box.w * 0.12, box.y - box.h * 0.05, box.w * 1.24, box.h * 1.12, box.w * 0.12);
    ctx.strokeStyle = 'rgba(20,20,20,0.1)'; ctx.lineWidth = Math.max(1, box.h * 0.012); ctx.stroke();
    if (state.logo.loaded) {
      drawImageContain(state.logo.img, box.x, box.y, box.w, box.h);
    } else {
      ctx.fillStyle = 'rgba(20,20,20,0.12)';
      roundedRectPath(ctx, box.x, box.y, box.w, box.h, box.w * 0.1); ctx.fill();
      ctx.fillStyle = COLORS.black; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 ${box.h * 0.14}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText('PEREIRA', box.x + box.w / 2, box.y + box.h / 2);
    }
    ctx.restore();
  }

  // --- Partidos ---
  function drawMatches(w, h) {
    const matches = state.matches.length ? state.matches : [createMatch({ home: 'EQUIPO LOCAL', away: 'EQUIPO VISITANTE', time: '00:00' })];
    const count = matches.length;

    const top = h * 0.29;
    const bottom = h * 0.94;
    const availableH = bottom - top;
    const gap = clamp(h * (count > 6 ? 0.012 : 0.018), h * 0.006, h * 0.024);
    let rowH = (availableH - gap * (count - 1)) / count;
    rowH = clamp(rowH, h * 0.072, h * 0.165);

    let actualGap = gap;
    let totalH = rowH * count + actualGap * (count - 1);
    if (totalH > availableH) {
      actualGap = Math.max(h * 0.004, (availableH - rowH * count) / Math.max(1, count - 1));
      totalH = rowH * count + actualGap * (count - 1);
    }
    const startY = top + Math.max(0, (availableH - totalH) / 2);
    const cardX = w * 0.055;
    const cardW = w * 0.89;
    const radius = Math.min(rowH * 0.2, h * 0.022);

    matches.forEach((match, i) => {
      const y = startY + i * (rowH + actualGap);
      drawMatchCard(match, cardX, y, cardW, rowH, radius, w, h, i);
    });
  }

  function drawMatchCard(match, x, y, w, hRow, radius, cw, ch, index) {
    // Sombra tarjeta
    ctx.save();
    ctx.shadowColor = 'rgba(20,20,20,0.13)';
    ctx.shadowBlur = hRow * 0.18;
    ctx.shadowOffsetY = hRow * 0.06;
    roundedRectPath(ctx, x, y, w, hRow, radius);
    ctx.fillStyle = COLORS.white;
    ctx.fill();
    ctx.restore();

    // Borde limpio
    ctx.save();
    roundedRectPath(ctx, x, y, w, hRow, radius);
    ctx.strokeStyle = 'rgba(20,20,20,0.08)';
    ctx.lineWidth = Math.max(1, ch * 0.0012);
    ctx.stroke();
    ctx.restore();

    // Acento lateral
    ctx.save();
    roundedRectPath(ctx, x, y, cw * 0.009, hRow, [radius, 0, 0, radius]);
    ctx.fillStyle = index % 2 === 0 ? COLORS.red : COLORS.black;
    ctx.fill();
    ctx.restore();

    // Layout interno con columnas fijas para evitar choques
    const pad = w * 0.022;
    const innerX = x + pad + cw * 0.004;
    const innerW = w - pad * 2 - cw * 0.004;
    const crestSize = clamp(hRow * 0.62, ch * 0.045, hRow * 0.78);
    const crestY = y + (hRow - crestSize) / 2;
    const centerW = clamp(w * 0.19, cw * 0.12, cw * 0.22);
    const centerX = innerX + (innerW - centerW) / 2;
    const sideGap = w * 0.014;
    const leftX = innerX;
    const leftW = centerX - sideGap - leftX;
    const rightX = centerX + centerW + sideGap;
    const rightW = innerX + innerW - rightX;

    // Columnas equipos: [crest] [name]
    const nameGap = w * 0.012;
    const homeCrestX = leftX;
    const homeNameX = homeCrestX + crestSize + nameGap;
    const homeNameW = Math.max(10, leftX + leftW - homeNameX);

    const awayCrestX = rightX + rightW - crestSize;
    const awayNameW = Math.max(10, awayCrestX - nameGap - rightX);
    const awayNameX = rightX;

    // Escudos
    drawCrestOrFallback(match.homeCrest, match.home, homeCrestX, crestY, crestSize, 'L');
    drawCrestOrFallback(match.awayCrest, match.away, awayCrestX, crestY, crestSize, 'V');

    const hasNote = !!(match.note || '').trim();
    const nameBase = hasNote ? hRow * 0.285 : hRow * 0.325;
    const nameSize = clamp(nameBase, ch * 0.016, ch * 0.044);
    const nameY = y + hRow / 2 + (hasNote ? -hRow * 0.09 : 0);

    // Nombres con ajuste de fuente y truncado por ancho máximo (no se salen)
    drawTeamName(match.home || 'EQUIPO LOCAL', homeNameX, nameY, homeNameW, nameSize, 'left');
    drawTeamName(match.away || 'EQUIPO VISITANTE', awayNameX + awayNameW, nameY, awayNameW, nameSize, 'right');

    // Nota/cancha opcional: línea centrada bajo el bloque central, con ancho limitado
    if (hasNote) {
      const noteSize = clamp(hRow * 0.145, ch * 0.01, ch * 0.02);
      ctx.save();
      ctx.fillStyle = '#5A4A2A';
      ctx.font = `700 ${noteSize}px "Segoe UI", Arial, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const noteText = (match.note || '').toUpperCase();
      const noteMaxW = Math.min(innerW * 0.5, centerW * 1.8);
      ctx.fillText(ellipsizeText(noteText, noteMaxW, ctx.font), x + w / 2, y + hRow * 0.86);
      ctx.restore();
    }

    // Centro: VS + hora en píldora
    drawCenterBlock(match, centerX, y, centerW, hRow, ch);
  }

  function drawTeamName(name, x, y, maxW, baseSize, align) {
    const txt = (name || '').toUpperCase().trim() || (align === 'left' ? 'EQUIPO LOCAL' : 'EQUIPO VISITANTE');
    const size = fitTextSize(txt, '900', baseSize, maxW, 'Arial Black, Arial, sans-serif', baseSize * 0.48);
    ctx.save();
    ctx.font = `900 ${size}px "Arial Black", "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = COLORS.black;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    ctx.fillText(ellipsizeText(txt, maxW, ctx.font), x, y);
    ctx.restore();
  }

  function drawCenterBlock(match, x, y, w, hRow, ch) {
    const cx = x + w / 2;
    const timeText = (match.time || '--:--').toUpperCase();
    const vsH = clamp(hRow * 0.26, ch * 0.014, ch * 0.024);
    const timeH = clamp(hRow * 0.42, ch * 0.026, ch * 0.05);
    const boxW = w * 0.88;
    const boxH = timeH * 1.35;
    const boxY = y + hRow * 0.52 - boxH / 2;

    // Caja hora
    ctx.save();
    roundedRectPath(ctx, cx - boxW / 2, boxY, boxW, boxH, boxH * 0.28);
    const tg = ctx.createLinearGradient(cx, boxY, cx, boxY + boxH);
    tg.addColorStop(0, COLORS.yellowLight); tg.addColorStop(1, COLORS.yellowDeep);
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = 'rgba(20,20,20,0.12)'; ctx.lineWidth = Math.max(1, ch * 0.0008); ctx.stroke();
    ctx.restore();

    // VS arriba de la hora
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${vsH * 0.72}px "Segoe UI", Arial, sans-serif`;
    const vsText = 'VS';
    const vsBadgeW = ctx.measureText(vsText).width + vsH * 1.2;
    const vsBadgeH = vsH * 1.05;
    const vsY = y + hRow * 0.28;
    roundedRectPath(ctx, cx - vsBadgeW / 2, vsY - vsBadgeH / 2, vsBadgeW, vsBadgeH, vsBadgeH * 0.3);
    ctx.fillStyle = COLORS.red; ctx.fill();
    ctx.fillStyle = COLORS.white;
    ctx.fillText(vsText, cx, vsY + vsH * 0.02);
    ctx.restore();

    // Hora
    const timeSize = fitTextSize(timeText, '900', timeH * 0.62, boxW * 0.82, 'Arial Black, Arial, sans-serif', timeH * 0.3);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${timeSize}px "Arial Black", "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = COLORS.black;
    ctx.fillText(ellipsizeText(timeText, boxW * 0.82, ctx.font), cx, boxY + boxH / 2 + boxH * 0.02);
    ctx.restore();
  }

  function drawCrestOrFallback(src, teamName, x, y, size, fallbackChar) {
    const entry = src ? getCachedImage(src) : null;
    // Marco circular/suave para consistencia
    ctx.save();
    roundedRectPath(ctx, x, y, size, size, size * 0.22);
    ctx.fillStyle = '#F7F1E3';
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,20,20,0.08)';
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.stroke();
    ctx.restore();

    if (entry && entry.loaded && !entry.error) {
      const pad = size * 0.1;
      drawImageContain(entry.img, x + pad, y + pad, size - pad * 2, size - pad * 2);
    } else {
      // Fallback con iniciales
      const initials = getInitials(teamName, fallbackChar);
      ctx.save();
      roundedRectPath(ctx, x, y, size, size, size * 0.22);
      const fg = ctx.createLinearGradient(x, y, x, y + size);
      fg.addColorStop(0, '#FFF9E8'); fg.addColorStop(1, '#EFE0C0');
      ctx.fillStyle = fg; ctx.fill();
      ctx.fillStyle = COLORS.redDeep;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `900 ${size * 0.34}px "Segoe UI", Arial, sans-serif`;
      ctx.fillText(initials, x + size / 2, y + size / 2 + size * 0.02, size * 0.8);
      ctx.restore();
    }
  }

  function getInitials(name, fallback) {
    const words = (name || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return fallback;
    const letters = words.slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return letters || fallback;
  }

  function drawImageContain(img, x, y, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.min(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function drawFooter(w, h) {
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.max(h * 0.015, 11)}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = COLORS.white;
    ctx.fillText('DEPORTIVO PEREIRA', w * 0.04, h * 0.977);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,253,247,0.85)';
    ctx.font = `700 ${Math.max(h * 0.012, 10)}px "Segoe UI", Arial, sans-serif`;
    ctx.fillText('MATCHDAY GENERATOR', w * 0.96, h * 0.977);
    ctx.restore();
  }

  // --- Utilidades de texto/dibujo ---
  function fitTextSize(text, weight, baseSize, maxWidth, family, minSize) {
    let size = baseSize;
    ctx.save();
    while (size > minSize) {
      ctx.font = `${weight} ${size}px ${family}`;
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= Math.max(1, size * 0.045);
    }
    ctx.restore();
    return Math.max(minSize, size);
  }
  function ellipsizeText(text, maxWidth, font) {
    ctx.save();
    ctx.font = font;
    if (ctx.measureText(text).width <= maxWidth) { ctx.restore(); return text; }
    let t = text;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
    ctx.restore();
    return t.length < text.length ? t.slice(0, -1).trimEnd() + '…' : text;
  }
  function roundedRectPath(context, x, y, w, h, r) {
    let radii = typeof r === 'number' ? [r, r, r, r] : r;
    radii = radii.map(val => Math.max(0, Math.min(val, w / 2, h / 2)));
    const [tl, tr, br, bl] = radii;
    context.beginPath();
    context.moveTo(x + tl, y);
    context.lineTo(x + w - tr, y);
    context.quadraticCurveTo(x + w, y, x + w, y + tr);
    context.lineTo(x + w, y + h - br);
    context.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    context.lineTo(x + bl, y + h);
    context.quadraticCurveTo(x, y + h, x, y + h - bl);
    context.lineTo(x, y + tl);
    context.quadraticCurveTo(x, y, x + tl, y);
    context.closePath();
  }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function escapeHtml(str) { return String(str).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

  // --- Exportación PNG robusta ---
  function downloadPNG() {
    setDownloadStatus('Generando PNG…', 'info');
    try {
      render();
      if (!canvas || !canvas.width || !canvas.height) throw new Error('El canvas no es válido o está vacío.');
      const filename = buildFilename();
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
          try {
            if (!blob) { fallbackDownload(filename); return; }
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            setDownloadStatus('PNG descargado correctamente.', 'success');
          } catch (err) { showDownloadError(err); }
        }, 'image/png');
      } else {
        fallbackDownload(filename);
      }
    } catch (err) { showDownloadError(err); }
  }
  function fallbackDownload(filename) {
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setDownloadStatus('PNG descargado (fallback toDataURL).', 'success');
    } catch (err) { showDownloadError(err); }
  }
  function showDownloadError(err) {
    console.error('Error al exportar PNG:', err);
    const msg = (err && err.message) ? err.message : 'Error desconocido al exportar.';
    setDownloadStatus('No se pudo descargar el PNG: ' + msg, 'error');
  }
  function buildFilename() {
    const base = [state.title, state.subtitle].filter(Boolean).join('-').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'matchday';
    return `${base}-${state.width}x${state.height}.png`;
  }
})();
