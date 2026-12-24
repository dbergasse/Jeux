// Socle commun des jeux en ligne : salons par code, synchronisation, salle d'attente.
// Dépend de db.js (DB.get / DB.put / DB.patch). Données : rooms/<jeu>/<CODE>.
const J = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').map(w => w.length > 3 ? w.replace(/(s|x)$/, '') : w).join(' ');
  const lev = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t } } return d[b.length] };
  // même mot à une faute près (au-delà de 4 lettres)
  const close = (a, b) => { const x = norm(a), y = norm(b); if (!x || !y) return false; return x === y || (y.length > 4 && lev(x, y) <= 1) || (y.length > 8 && lev(x, y) <= 2) };
  const hash = s => { let h = 1779033703 ^ s.length; for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19 } return h >>> 0 };
  const rng = seed => { let a = typeof seed === 'number' ? seed : hash(String(seed)); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
  const shuffle = (a, r = Math.random) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a };
  const sshuffle = (a, seed) => shuffle(a, rng(seed));
  // Tire n éléments. "used" va de la plus ancienne à la plus récente : d'abord les jamais jouées, puis les plus anciennes.
  // Avec "cat" (élément -> thème), une même partie mélange le plus de thèmes possible.
  const pick = (pool, n, used, cat) => {
    n = Math.min(n, pool.length);
    const seen = new Set(used); let fresh = shuffle(pool.map((_, i) => i).filter(i => !seen.has(i)));
    const out = [], cnt = {};
    while (out.length < n && fresh.length) {
      let k = 0;
      if (cat) { const c = i => cnt[cat(pool[i])] || 0, m = Math.min(...fresh.map(c)); k = fresh.findIndex(i => c(i) === m) }
      const i = fresh.splice(k, 1)[0]; if (cat) { const c = cat(pool[i]); cnt[c] = (cnt[c] || 0) + 1 } out.push(i);
    }
    for (const i of used) { if (out.length >= n) break; if (i < pool.length && !out.includes(i)) out.push(i) }
    return shuffle(out);
  };
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v) } catch (e) { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } } };
  // pions-visages, les mêmes que dans « Le jury a parlé »
  const COLORS = ['#ff4f3a', '#2541ff', '#12a150', '#ff9f1c', '#e0368a', '#00a3c4', '#8a4dff', '#8b5a3c', '#c7b800', '#ff7eb6', '#5b3df5', '#1d8f6a'];
  const K = '#1d1a16';
  const EYES = [
    `<circle cx="14" cy="17" r="2.6" fill="${K}"/><circle cx="26" cy="17" r="2.6" fill="${K}"/>`,
    `<circle cx="14" cy="17" r="4.6" fill="#fff"/><circle cx="26" cy="17" r="4.6" fill="#fff"/><circle cx="15.3" cy="18" r="2" fill="${K}"/><circle cx="27.3" cy="18" r="2" fill="${K}"/>`,
    `<path d="M10 17q4 3 8 0M22 17q4 3 8 0" stroke="${K}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`,
    `<circle cx="14" cy="17" r="4.6" fill="#fff" stroke="${K}" stroke-width="2"/><circle cx="26" cy="17" r="4.6" fill="#fff" stroke="${K}" stroke-width="2"/><path d="M18.6 17h2.8" stroke="${K}" stroke-width="2"/><circle cx="14" cy="17.5" r="1.7" fill="${K}"/><circle cx="26" cy="17.5" r="1.7" fill="${K}"/>`];
  const MOUTH = [
    `<path d="M14 25q6 5 12 0" stroke="${K}" stroke-width="2.3" fill="none" stroke-linecap="round"/>`,
    `<ellipse cx="20" cy="27" rx="3" ry="3.4" fill="${K}"/>`,
    `<path d="M13 24.5h14q-1.5 6.5-7 6.5t-7-6.5z" fill="${K}"/>`];
  const av = (i, name, s = 32) => `<svg class="av" width="${s}" height="${s}" viewBox="0 0 40 40" role="img" aria-label="${esc(name || '')}"><circle cx="20" cy="20" r="18" fill="${COLORS[i % COLORS.length]}" stroke="var(--line)" stroke-width="2.5"/><path d="M9 12a13 13 0 0 1 9-6" stroke="#fff" stroke-opacity=".55" stroke-width="2.5" fill="none" stroke-linecap="round"/>${EYES[i % 4]}${MOUTH[i % 3]}</svg>`;
  return { esc, norm, lev, close, rng, shuffle, sshuffle, pick, ls, COLORS, av };
})();

const Room = {
  game: '', code: '', pid: '', d: null, ws: 0, timer: null, onChange: null, last: '', netErr: false,
  base() { return `rooms/${this.game}/${this.code}` },
  newId() { return Math.random().toString(36).slice(2, 10) },
  storeKey(code) { return `room-${this.game}-${code}` },
  players() {
    const p = (this.d && this.d.players) || {};
    return Object.entries(p).filter(([, v]) => v && v.name).sort((a, b) => a[1].at - b[1].at || (a[0] < b[0] ? -1 : 1)).map(([pid, v], i) => ({ pid, name: v.name, i }));
  },
  idx(pid) { const l = this.players(); const k = l.findIndex(p => p.pid === pid); return k < 0 ? 0 : k },
  name(pid) { const p = this.d && this.d.players && this.d.players[pid]; return p ? p.name : '?' },
  isHost() { return this.d && this.d.host === this.pid },
  async create(name, cfg) {
    let code, n = 0;
    const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    do { code = Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join(''); n++ } while (n < 8 && await DB.get(`rooms/${this.game}/${code}`));
    const pid = this.newId(), now = Date.now();
    const d = { game: this.game, host: pid, at: now, cfg, players: { [pid]: { name, at: now } } };
    await DB.put(`rooms/${this.game}/${code}`, d);
    this.code = code; this.pid = pid; this.d = d; J.ls.set(this.storeKey(code), pid);
    this.startPoll(); return code;
  },
  async peek(code) { return DB.get(`rooms/${this.game}/${code}`) },
  async join(code, name) {
    const d = await this.peek(code);
    if (!d || !d.players) throw new Error('Aucune partie avec ce code.');
    if (d.game && d.game !== this.game) throw new Error('Ce code correspond à un autre jeu.');
    const mine = J.ls.get(this.storeKey(code), null);
    if (mine && d.players[mine]) { this.code = code; this.pid = mine; this.d = d; this.startPoll(); return 'back' }
    if (d.plan) throw new Error('La partie a déjà commencé : attends la suivante.');
    const taken = Object.values(d.players).some(p => p && J.norm(p.name) === J.norm(name));
    if (taken) throw new Error('Ce prénom est déjà pris dans cette partie.');
    const pid = this.newId();
    this.code = code; this.pid = pid; this.d = d;
    await this.put(`players/${pid}`, { name, at: Date.now() });
    J.ls.set(this.storeKey(code), pid);
    this.startPoll(); return 'new';
  },
  async resume(code) {
    const mine = J.ls.get(this.storeKey(code), null);
    if (!mine) return false;
    const d = await this.peek(code);
    if (!d || !d.players || !d.players[mine]) return false;
    this.code = code; this.pid = mine; this.d = d; this.startPoll(); return true;
  },
  setIn(path, val) {
    const parts = path.split('/'); let o = this.d;
    for (let i = 0; i < parts.length - 1; i++) { if (!o[parts[i]] || typeof o[parts[i]] !== 'object') o[parts[i]] = {}; o = o[parts[i]] }
    const k = parts[parts.length - 1]; if (val === null) delete o[k]; else o[k] = val;
  },
  async put(path, val) {
    this.ws++; this.setIn(path, JSON.parse(JSON.stringify(val))); this.emit();
    try { await DB.put(`${this.base()}/${path}`, val) } finally { this.ws++ }
  },
  async patch(obj) {
    this.ws++; for (const k in obj) this.setIn(k, obj[k] === null ? null : JSON.parse(JSON.stringify(obj[k]))); this.emit();
    try { await DB.patch(this.base(), obj) } finally { this.ws++ }
  },
  emit() { this.last = JSON.stringify(this.d); this.onChange && this.onChange() },
  async refresh() {
    if (!this.code) return;
    const w = this.ws;
    try {
      const g = await DB.get(this.base());
      if (this.netErr) { this.netErr = false; this.onChange && this.onChange() }
      if (w !== this.ws || !this.code) return;
      if (!g) { this.leave(); Shell.clearHash(); Shell.err = 'Cette partie n\'existe plus.'; this.onChange && this.onChange(); return }
      if (!g.players || !g.players[this.pid]) { this.leave(); Shell.clearHash(); Shell.err = 'Tu as été retiré de la partie.'; this.onChange && this.onChange(); return }
      const s = JSON.stringify(g);
      if (s !== this.last) { this.d = g; this.last = s; this.onChange && this.onChange() }
    } catch (e) { if (!this.netErr) { this.netErr = true; this.onChange && this.onChange() } }
  },
  startPoll() {
    this.last = JSON.stringify(this.d);
    clearInterval(this.timer); this.timer = setInterval(() => this.refresh(), 2000);
  },
  leave() { clearInterval(this.timer); this.timer = null; this.code = ''; this.pid = ''; this.d = null; this.last = '' }
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) Room.refresh() });

const Shell = {
  G: null, err: '', busy: false, lastHtml: '', cfg: null, copied: false, sure: '', lastKey: '',
  init(G) {
    this.G = G; Room.game = G.id;
    this.cfg = Object.assign({}, G.defaults, J.ls.get('cfg-' + G.id, {}));
    Room.onChange = () => this.render();
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-sh],[data-act]'); if (!b || b.disabled) return;
      if (b.dataset.sh) this.act(b.dataset.sh, b.dataset); else this.gameAct(b.dataset.act, b.dataset);
    });
    document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (f.dataset.sh) this.act(f.dataset.sh, f.dataset); else if (f.dataset.act) this.gameAct(f.dataset.act, f.dataset) });
    window.addEventListener('hashchange', () => this.boot());
    this.boot();
  },
  myName() { return J.ls.get('jeux-nom', '') },
  hashCode() { const h = location.hash.slice(1).toUpperCase(); return /^[A-Z]{4}$/.test(h) ? h : '' },
  link() { return location.href.split('#')[0] + '#' + Room.code },
  async boot() {
    const h = this.hashCode();
    if (h && h === Room.code) return;
    if (Room.code) Room.leave();
    this.render();
    if (!DB.ok()) return;
    const code = h || J.ls.get('room-last-' + this.G.id, '');
    if (!code) return;
    try { if (await Room.resume(code)) { this.setHash(); this.render(); return } } catch (e) { }
    if (!h) J.ls.set('room-last-' + this.G.id, '');
    this.render();
  },
  setHash() { J.ls.set('room-last-' + this.G.id, Room.code); try { history.replaceState(null, '', '#' + Room.code) } catch (e) { } },
  clearHash() { J.ls.set('room-last-' + this.G.id, ''); try { history.replaceState(null, '', location.pathname + location.search) } catch (e) { } },
  dbMsg(e) { const m = String(e && e.message || e); if (/http 40[13]/.test(m)) return 'La base de données refuse l\'accès : vérifie les règles Firebase (voir les instructions).'; if (/^http|abort|fetch|network|Failed/i.test(m)) return 'Impossible de joindre la base de données. Vérifie ta connexion.'; return m },
  async act(a, ds) {
    const G = this.G;
    if (a !== 'quit') this.sure = this.sure === 'quit' ? '' : this.sure;
    switch (a) {
      case 'cfg': this.cfg[ds.k] = isNaN(+ds.v) ? ds.v : +ds.v; J.ls.set('cfg-' + G.id, this.cfg); this.render(); return;
      case 'create': {
        const name = (document.getElementById('cname').value || '').trim().slice(0, 16);
        if (!name) { this.err = 'Écris ton prénom.'; this.render(); return }
        J.ls.set('jeux-nom', name); this.busy = true; this.err = ''; this.render();
        try { await Room.create(name, Object.assign({}, this.cfg)); this.setHash() } catch (e) { this.err = this.dbMsg(e) }
        this.busy = false; this.render(); return;
      }
      case 'join': {
        const code = (document.getElementById('jcode').value || '').toUpperCase().replace(/[^A-Z]/g, '');
        const name = (document.getElementById('jname').value || '').trim().slice(0, 16);
        if (code.length !== 4) { this.err = 'Le code fait 4 lettres.'; this.render(); return }
        if (!name) { this.err = 'Écris ton prénom.'; this.render(); return }
        J.ls.set('jeux-nom', name); this.busy = true; this.err = ''; this.render();
        try { await Room.join(code, name); this.setHash() } catch (e) { this.err = this.dbMsg(e) }
        this.busy = false; this.render(); return;
      }
      case 'copy': try { await navigator.clipboard.writeText(this.link()); this.copied = true } catch (e) { const el = document.getElementById('lnk'); if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r) } } this.render(); setTimeout(() => { this.copied = false; this.render() }, 2500); return;
      case 'kick': if (Room.isHost()) await this.safe(() => Room.put('players/' + ds.p, null)); return;
      case 'start': {
        const order = Room.players().map(p => p.pid);
        if (order.length < G.min) return;
        this.busy = true; this.render();
        const used = await this.usedGet();
        const plan = G.plan(Room.d.cfg || this.cfg, order, used);
        await this.safe(() => Room.patch({ plan, r: null, cur: 0, started: Date.now() }));
        this.usedSave(used, plan.used);
        this.busy = false; this.render(); return;
      }
      case 'restart': {
        if (this.busy) return; this.busy = true;
        const order = Room.players().map(p => p.pid);
        const used = await this.usedGet();
        const plan = G.plan(Room.d.cfg || this.cfg, order, used);
        await this.safe(() => Room.patch({ plan, r: null, cur: 0, started: Date.now() }));
        this.usedSave(used, plan.used);
        this.busy = false; return;
      }
      case 'lobby': if (Room.isHost()) await this.safe(() => Room.patch({ plan: null, r: null, cur: 0 })); return;
      case 'quit': if (this.sure === 'quit') { this.sure = ''; Room.leave(); this.clearHash(); this.render() } else { this.sure = 'quit'; this.render(); setTimeout(() => { if (this.sure === 'quit') { this.sure = ''; this.render() } }, 3000) } return;
      case 'force': if (this.sure === ds.path) { this.sure = ''; await this.safe(() => Room.put(ds.path, JSON.parse(ds.v))) } else { this.sure = ds.path; this.render() } return;
    }
  },
  // questions déjà jouées : gardées sur le téléphone ET dans la base, pour toute la famille
  async usedGet() {
    let u = J.ls.get('used-' + this.G.id, []);
    try { const r = await DB.get('rooms/_used/' + this.G.id); if (Array.isArray(r)) u = [...u.filter(x => !r.includes(x)), ...r] } catch (e) { }
    return u.filter(x => Number.isInteger(x) && x >= 0 && x < this.G.size);
  },
  async usedSave(used, add) {
    add = add || [];
    const u = [...used.filter(x => !add.includes(x)), ...add]; // les plus récentes à la fin
    J.ls.set('used-' + this.G.id, u);
    try { await DB.put('rooms/_used/' + this.G.id, u) } catch (e) { }
  },
  async gameAct(a, ds) { try { await this.G.act(a, ds) } catch (e) { this.err = this.dbMsg(e); this.render() } },
  async safe(fn) { try { await fn() } catch (e) { this.err = this.dbMsg(e); this.render() } },
  top() {
    return `<header class="bar"><a class="home-link" href="index.html" aria-label="Retour à l'accueil du site">← Jeux</a><span>${J.esc(this.G.name)}${Room.code ? ' · ' + Room.code : ''}</span>${Room.code ? `<button class="ghost" data-sh="quit">${this.sure === 'quit' ? 'Sûr ?' : 'Quitter'}</button>` : '<span></span>'}</header>`;
  },
  // liste d'attente : qui a fini, qui doit encore jouer, + bouton pour continuer sans les retardataires
  wait(pids, doneSet, forcePath, label) {
    const left = pids.filter(p => !doneSet.has(p));
    return `<div class="waiting"><ul class="plist">${pids.map(p => `<li class="${doneSet.has(p) ? 'ok' : ''} ${p === Room.pid ? 'me' : ''}">${J.av(Room.idx(p), Room.name(p), 30)}${J.esc(Room.name(p))}<span class="tag">${doneSet.has(p) ? (label || 'a répondu') : 'en cours…'}</span></li>`).join('')}</ul>
    ${forcePath && left.length && doneSet.size ? `<button class="ghost wide" data-sh="force" data-path="${forcePath}" data-v='${JSON.stringify([...doneSet])}'>${this.sure === forcePath ? 'Sûr ? ' + left.map(p => Room.name(p)).join(', ') + ' ne compter' + (left.length > 1 ? 'ont' : 'a') + ' pas' : 'Continuer sans attendre'}</button>` : ''}</div>`;
  },
  home() {
    const G = this.G, h = this.hashCode(), nm = J.esc(this.myName());
    const on = DB.ok();
    const join = `<div class="card"><h2>Rejoindre une partie</h2>
      <form data-sh="join"><label class="field"><span>Code</span><input class="input code-in" id="jcode" maxlength="4" autocomplete="off" value="${h}" placeholder="ABCD"></label>
      <label class="field"><span>Ton prénom</span><input class="input" id="jname" maxlength="16" autocomplete="off" value="${nm}"></label>
      <button class="big" ${on && !this.busy ? '' : 'disabled'}>Rejoindre</button></form></div>`;
    const create = `<div class="card"><h2>Créer une partie</h2>
      <form data-sh="create"><label class="field"><span>Ton prénom</span><input class="input" id="cname" maxlength="16" autocomplete="off" value="${nm}"></label>
      <div style="margin-top:8px">${G.options(this.cfg)}</div>
      <button class="big" ${on && !this.busy ? '' : 'disabled'}>${this.busy ? 'Création…' : 'Créer la partie'}</button></form></div>`;
    return `<div class="screen"><header class="bar"><a class="home-link" href="index.html">← Jeux</a><span></span><span></span></header>
<section class="hero band"><div class="wrap"><div><h1>${J.esc(G.name)}</h1><p>${G.tagline}</p></div><div class="art">${G.art}</div></div></section>
<section class="band"><div class="wrap">
${on ? '' : '<p class="err">La base de données n\'est pas configurée dans db.js : ce jeu ne peut pas fonctionner.</p>'}
${this.err ? `<p class="err">${J.esc(this.err)}</p>` : ''}
<div class="grid2">${h ? join + create : create + join}</div>
<h2 style="margin-top:36px">Comment on joue</h2>
<div class="how">${G.how.map(([t, p]) => `<div><h3>${t}</h3><p>${p}</p></div>`).join('')}</div>
${G.extra || ''}
</div></section></div>`;
  },
  lobby() {
    const G = this.G, pl = Room.players(), host = Room.isHost(), n = pl.length;
    const hostName = Room.name(Room.d.host);
    return `${this.top()}<section class="band screen"><div class="narrow">
<div class="center"><p style="margin:0;font-weight:800">Code de la partie</p><div class="code">${Room.code}</div>
<p class="hint">Envoie ce lien aux autres joueurs, ou donne-leur le code :</p><span class="link" id="lnk">${J.esc(this.link())}</span>
<button class="ghost wide" data-sh="copy">${this.copied ? 'Lien copié !' : 'Copier le lien'}</button></div>
<h2 style="margin-top:26px">Joueurs (${n})</h2>
<ul class="plist">${pl.map(p => `<li class="${p.pid === Room.pid ? 'me' : ''}">${J.av(p.i, p.name, 32)}${J.esc(p.name)}${p.pid === Room.d.host ? '<span class="tag">organise</span>' : host ? `<button data-sh="kick" data-p="${p.pid}" aria-label="Retirer ${J.esc(p.name)}">×</button>` : ''}</li>`).join('')}</ul>
<p class="hint">${G.cfgText(Room.d.cfg || this.cfg)}</p>
${this.err ? `<p class="err">${J.esc(this.err)}</p>` : ''}
${host ? `<button class="big" data-sh="start" ${n >= G.min && !this.busy ? '' : 'disabled'}>${n < G.min ? `Il faut au moins ${G.min} joueurs` : this.busy ? 'Lancement…' : 'Lancer la partie'}</button>`
        : `<p class="banner" style="margin-top:18px">En attente du lancement par ${J.esc(hostName)}…</p>`}
</div></section>`;
  },
  render() {
    const app = document.getElementById('app');
    // conserver la saisie en cours et le focus malgré les rafraîchissements
    const keep = {}; app.querySelectorAll('input[id],textarea[id]').forEach(el => { keep[el.id] = el.type === 'checkbox' ? el.checked : el.value });
    const act = document.activeElement, fid = act && act.id, sel = act && 'selectionStart' in act ? [act.selectionStart, act.selectionEnd] : null;
    let html, key;
    if (!Room.d) { html = this.home(); key = 'home' }
    else if (!Room.d.plan) { html = this.lobby(); key = 'lobby' }
    else { html = this.G.render(); key = 'g' + this.G.key() }
    if (Room.netErr && Room.d) html += '<div class="net">Connexion perdue, nouvelle tentative…</div>';
    if (html === this.lastHtml && key === this.lastKey) return;
    this.lastHtml = html;
    const y = window.scrollY;
    app.innerHTML = html;
    for (const id in keep) { const el = document.getElementById(id); if (el && el.dataset.keep !== 'no') { if (el.type === 'checkbox') el.checked = keep[id]; else if (keep[id] !== '' || !el.value) el.value = keep[id] } }
    if (fid) { const el = document.getElementById(fid); if (el) { el.focus({ preventScroll: true }); if (sel && 'setSelectionRange' in el) try { el.setSelectionRange(sel[0], sel[1]) } catch (e) { } } }
    if (key !== this.lastKey) { window.scrollTo(0, 0); this.lastKey = key; this.err = '' } else window.scrollTo(0, y);
  }
};
