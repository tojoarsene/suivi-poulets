(function () {
  'use strict';
  const C = window.Calculs;
  const CLE = 'suivi-poulets-de-chair/v1';
  const $ = s => document.querySelector(s);
  const nb = (v, d = 0) => (v === null || v === undefined ? '' : v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const signe = (v, d) => { const n = nb(Math.abs(v), d); return (Number(Math.abs(v).toFixed(d)) === 0 ? '' : v > 0 ? '+' : '−') + n; };
  const brut = v => (v === null || v === undefined ? '' : String(v).replace('.', ','));
  const dateFR = iso => (iso ? iso.split('-').reverse().join('/') : '');
  const aujourdhui = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

  /* ---------- État et sauvegarde ---------- */
  const idNeuf = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const lotVide = (base = {}) => ({ id: idNeuf(), ferme: base.ferme || '', souche: base.souche || '', date: '', effectif: null, lot: '', jours: {} });

  let etat, jour = 0, resultat, minuteur;

  function charger() {
    let source = null;
    try {
      source = localStorage.getItem(CLE);
      if (source) {
        const d = JSON.parse(source);
        const lots = d.lots.map(C.normaliser);
        lots.forEach(l => { l.id = l.id || idNeuf(); });
        if (lots.length) return { lots, actif: lots.some(l => l.id === d.actif) ? d.actif : lots[0].id };
      }
    } catch (e) {
      // Ne jamais écraser des données illisibles : on en garde une copie.
      try { if (source) localStorage.setItem(CLE + '/copie-' + Date.now(), source); } catch (_) { /* rien à faire */ }
      setTimeout(() => dire("Les données enregistrées n'ont pas pu être relues. Importe ta dernière sauvegarde JSON."), 0);
    }
    const l = lotVide();
    return { lots: [l], actif: l.id };
  }

  function enregistrer() {
    try {
      localStorage.setItem(CLE, JSON.stringify(etat));
      const h = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      $('#etat-sauvegarde').textContent = `Enregistré sur cet appareil à ${h}.`;
    } catch (e) {
      dire("Enregistrement impossible sur cet appareil (navigation privée ou mémoire pleine). Exporte tes données avant de fermer.", true);
    }
  }

  const lot = () => etat.lots.find(l => l.id === etat.actif);
  const nomLot = l => [l.lot ? 'Lot ' + l.lot : 'Lot sans numéro', l.ferme, dateFR(l.date)].filter(Boolean).join(' · ');

  function dire(texte, reste) {
    const m = $('#message');
    m.textContent = texte;
    m.hidden = false;
    clearTimeout(minuteur);
    if (!reste) minuteur = setTimeout(() => { m.hidden = true; }, 9000);
  }

  function jourParDefaut() {
    const l = lot(), a = l.date ? C.ageAu(l.date, aujourdhui()) : null;
    if (a !== null && a >= 0 && a <= C.AGE_MAX) return a;
    return Math.max(0, C.calculer(l).dernier);
  }

  /* ---------- Saisie ---------- */
  const TYPES = { morts: 'entier', aliment: 'decimal', poids: 'decimal', note: 'texte' };

  function saisirJour(age, champ, input) {
    const l = lot();
    let v;
    if (TYPES[champ] === 'texte') v = input.value;
    else {
      v = C.lireNombre(input.value, TYPES[champ] === 'entier');
      if (Number.isNaN(v)) { input.setAttribute('aria-invalid', 'true'); return; }
    }
    input.removeAttribute('aria-invalid');
    const j = Object.assign({ morts: null, aliment: null, poids: null, note: '' }, l.jours[age]);
    j[champ] = v;
    if (j.morts === null && j.aliment === null && j.poids === null && !j.note) delete l.jours[age];
    else l.jours[age] = j;
    enregistrer();
    afficher(input);
  }

  // En quittant un champ invalide, on rétablit la dernière valeur enregistrée et on le dit.
  function quitter(input, valeur, aide) {
    if (input.getAttribute('aria-invalid') !== 'true') return;
    const refusee = input.value;
    input.value = brut(valeur);
    input.removeAttribute('aria-invalid');
    dire(`« ${refusee} » n'a pas été enregistré : ${aide}`);
  }
  const AIDE = { morts: 'il faut un nombre entier.', aliment: 'il faut un nombre, par exemple 12,5.', poids: 'il faut un nombre en grammes, par exemple 480.' };

  /* ---------- Frise des jours, fiche repliable, thème ---------- */
  const frise = [];
  function construireFrise() {
    for (let a = 0; a <= C.AGE_MAX; a++) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = a;
      b.addEventListener('click', () => allerAu(a));
      frise.push(b);
    }
    $('#frise').append(...frise);
  }
  function afficherFrise(l) {
    const auj = l.date ? C.ageAu(l.date, aujourdhui()) : null;
    frise.forEach((b, a) => {
      const j = l.jours[a] || {}, saisi = j.morts != null || j.aliment != null || j.poids != null;
      b.className = [saisi && 'saisi', j.poids != null && 'pese', a === auj && 'auj'].filter(Boolean).join(' ');
      b.setAttribute('aria-label', `Jour ${a}${saisi ? ', saisi' : ', vide'}${j.poids != null ? ', avec pesée' : ''}${a === auj ? ", aujourd'hui" : ''}`);
      if (a === jour) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }
  function centrerFrise() {
    const f = $('#frise'), b = frise[jour];
    f.scrollLeft = b.offsetLeft - f.offsetLeft - (f.clientWidth - b.offsetWidth) / 2;
  }

  let replie = false;
  function plier(oui) {
    replie = oui;
    $('#fiche').classList.toggle('replie', oui);
    $('#plier').textContent = oui ? 'Modifier' : 'Replier';
    $('#plier').setAttribute('aria-expanded', String(!oui));
  }
  const plierSiRemplie = () => plier(!!(lot().date && lot().effectif));

  const CLE_THEME = 'suivi-poulets-de-chair/theme';
  function poserTheme(clair) {
    if (clair) document.documentElement.dataset.theme = 'clair'; else delete document.documentElement.dataset.theme;
    $('#theme').textContent = clair ? 'Mode sombre' : 'Mode clair';
    $('meta[name=theme-color]').content = clair ? '#ffffff' : '#13201c';
  }

  function allerAu(a) { jour = Math.min(C.AGE_MAX, Math.max(0, a)); afficher(); centrerFrise(); }

  /* ---------- Affichage ---------- */
  const COLS = [ // [clé, classe, rendu]
    ['date', '', l => dateFR(l.date)],
    ['morts', 'saisie'],
    ['cumMorts', '', l => nb(l.cumMorts)],
    ['mortJour', '', l => nb(l.mortJour, 2)],
    ['mortCumul', '', l => nb(l.mortCumul, 2), 'mortalite'],
    ['stdMort', 'std', l => nb(l.std.mortalite, 2)],
    ['vivants', 'fin', l => nb(l.vivants)],
    ['stdAl', 'std', l => nb(l.std.aliment)],
    ['alimentOiseau', '', l => nb(l.alimentOiseau)],
    ['aliment', 'saisie'],
    ['cumAliment', 'fin', l => nb(l.cumAliment, 1)],
    ['stdPoids', 'std', l => nb(l.std.poids)],
    ['poids', 'saisie'],
    ['estime', 'est', l => (l.poidsEstime ? nb(l.poids) : '')],
    ['ecart', 'fin', l => (l.ecartPoidsPct === null ? '' : signe(l.ecartPoidsPct, 1)), 'poids'],
    ['stdIC', 'std', l => nb(l.std.ic, 2)],
    ['ic', 'fin', l => nb(l.ic, 2), 'ic'],
    ['note', 'saisie']
  ];
  const NOMS = { morts: 'Morts', aliment: 'Aliment en kg', poids: 'Pesée en g', note: 'Remarque' };
  const cellules = [];

  function construireTable() {
    const tb = $('#table tbody');
    for (let a = 0; a <= C.AGE_MAX; a++) {
      const tr = document.createElement('tr'), ref = { tr };
      const th = document.createElement('th');
      th.scope = 'row'; th.className = 'colle';
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = a; b.setAttribute('aria-label', `Ouvrir le jour ${a}`);
      b.addEventListener('click', () => { allerAu(a); $('.saisie').scrollIntoView({ block: 'start' }); });
      th.append(b); tr.append(th);
      for (const [cle, classe] of COLS) {
        const td = document.createElement('td');
        if (classe === 'saisie') {
          td.className = 'case';
          const i = document.createElement('input');
          i.dataset.champ = cle; i.autocomplete = 'off';
          i.setAttribute('aria-label', `${NOMS[cle]}, jour ${a}`);
          if (cle === 'note') i.maxLength = 300; else i.inputMode = cle === 'morts' ? 'numeric' : 'decimal';
          i.addEventListener('input', () => saisirJour(a, cle, i));
          i.addEventListener('blur', () => quitter(i, (lot().jours[a] || {})[cle], AIDE[cle]));
          i.addEventListener('keydown', e => {
            const d = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key], v = d && cellules[a + d];
            if (v) { e.preventDefault(); v[cle].focus(); v[cle].select(); }
          });
          td.append(i); ref[cle] = i;
        } else { td.className = classe; ref[cle] = td; }
        tr.append(td);
      }
      tb.append(tr); cellules.push(ref);
    }
  }

  const poser = (input, v, source) => { if (input !== source) { input.value = v; input.removeAttribute('aria-invalid'); } };

  function afficher(source) {
    const l = lot();
    resultat = C.calculer(l);

    const sel = $('#choix-lot');
    sel.replaceChildren(...etat.lots.map(x => new Option(nomLot(x), x.id, false, x.id === etat.actif)));
    document.querySelectorAll('#entete input').forEach(i => poser(i, i.dataset.champ === 'effectif' ? brut(l.effectif) : l[i.dataset.champ], source));

    const L = resultat.lignes[jour], s = l.jours[jour] || {};
    $('#jour-titre').textContent = 'Jour ' + jour;
    $('#jour-date').textContent = L.date
      ? new Date(L.date + 'T00:00:00Z').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) + (L.date === aujourdhui() ? " (aujourd'hui)" : '')
      : "Indique la date d'entrée pour voir la date";
    $('#jour-prec').disabled = jour === 0;
    $('#jour-suiv').disabled = jour === C.AGE_MAX;
    document.querySelectorAll('#quotidien input').forEach(i => poser(i, brut(s[i.dataset.champ]), source));
    $('#repere').textContent = L.std.aliment === null ? "Pas de quantité standard au jour 0."
      : L.alimentPrevu === null ? `Standard : ${L.std.aliment} g par poulet.`
        : `Standard du jour : ${nb(L.alimentPrevu, 1)} kg pour le lot (${L.std.aliment} g par poulet).`;

    cellules.forEach((r, a) => {
      const x = resultat.lignes[a], sj = l.jours[a] || {};
      r.tr.classList.toggle('choisi', a === jour);
      for (const [cle, classe, rendu, type] of COLS) {
        if (classe === 'saisie') {
          poser(r[cle], brut(sj[cle]), source);
          if (cle === 'note') r[cle].parentNode.dataset.note = sj.note || ''; // texte complet à l'impression
        }
        else {
          r[cle].textContent = rendu(x);
          if (type) r[cle].className = [classe, C.etat(type, x)].filter(Boolean).join(' ');
        }
      }
    });

    $('#resume').textContent = [l.ferme, l.souche, l.effectif ? nb(l.effectif) + ' poulets' : '', l.date ? 'entrés le ' + dateFR(l.date) : ''].filter(Boolean).join(' · ');
    afficherFrise(l);
    afficherBilan(l);
    afficherConseils(l);
    dessiner();
  }

  const VERDICT = { ok: '✓ Dans le standard', surveiller: '▲ À surveiller', alerte: '■ Alerte' };

  function afficherBilan(l) {
    const { lignes, dernier, dernierePesee, alertes } = resultat;
    const d = dernier >= 0 ? lignes[dernier] : null;
    let p = null;
    for (const x of lignes) if (x.poids !== null) p = x;
    let i = null;
    for (const x of lignes) if (x.ic !== null) i = x;
    const items = [
      ['Poulets vivants', d && d.vivants !== null ? nb(d.vivants) : '–',
        d && d.vivants !== null ? `Au jour ${d.age}, sur ${nb(l.effectif)} entrés` : l.effectif ? 'Aucune saisie quotidienne' : "Renseigne l'effectif initial", null],
      ['Mortalité cumulée', d && d.mortCumul !== null ? nb(d.mortCumul, 2) + ' %' : '–',
        d && d.mortCumul !== null && d.std.mortalite !== null ? `Standard ${nb(d.std.mortalite, 2)} % au jour ${d.age}, écart ${signe(d.ecartMort, 2)} pt` : '', d && C.etat('mortalite', d)],
      ['Poids moyen' + (p ? (p.poidsEstime ? ' estimé' : ' pesé') : ''), p ? (p.poidsEstime ? '≈ ' : '') + nb(p.poids) + ' g' : '–',
        p ? `Standard ${nb(p.std.poids)} g au jour ${p.age}, écart ${signe(p.ecartPoids, 0)} g (${signe(p.ecartPoidsPct, 1)} %)` : "Saisis l'aliment ou une pesée", p && C.etat('poids', p)],
      ['IC réel', i ? nb(i.ic, 2) : '–',
        i ? `Standard ${nb(i.std.ic, 2)} à la pesée du jour ${dernierePesee}, écart ${signe(i.ecartIC, 2)}` : "Demande au moins une pesée et l'aliment cumulé", i && C.etat('ic', i)],
      ['Aliment cumulé', d ? nb(d.cumAliment, 1) + ' kg' : '–',
        d && d.alimentPrevu !== null && d.alimentOiseau !== null ? `Jour ${d.age} : ${nb(d.alimentOiseau)} g par poulet, standard ${d.std.aliment} g` : '', null]
    ];
    $('#indicateurs').replaceChildren(...items.map(([nom, val, ref, e]) => {
      const div = document.createElement('div');
      div.className = 'ind';
      const mk = (t, c, x) => { const n = document.createElement(t); n.className = c; n.textContent = x; return n; };
      div.append(mk('dt', '', nom), mk('dd', 'val', val), mk('dd', 'ref', ref), mk('dd', 'verdict ' + (e || ''), e ? VERDICT[e] : ''));
      return div;
    }));
    $('#alertes').replaceChildren(...alertes.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
  }

  const NIVEAUX = { urgent: '■ Urgent', corriger: '▲ À corriger', prevoir: '● À prévoir', bon: '✓ Bon' };

  function afficherConseils(l) {
    const mk = (t, c, x) => { const n = document.createElement(t); n.className = c; n.textContent = x; return n; };
    $('#conseils').replaceChildren(...C.conseils(l, resultat, aujourdhui()).map(c => {
      const a = document.createElement('article');
      a.append(mk('p', 'niveau ' + c.niveau, NIVEAUX[c.niveau]), mk('h3', '', c.titre), mk('p', 'constat', c.constat));
      if (c.actions.length) {
        const ul = document.createElement('ul');
        ul.append(...c.actions.map(x => mk('li', '', x)));
        a.append(ul);
      }
      return a;
    }));
  }

  /* ---------- Graphiques SVG ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (t, attrs, ...enfants) => {
    const e = document.createElementNS(NS, t);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    e.append(...enfants);
    return e;
  };
  const GRAPHES = [
    { id: '#g-poids', titre: 'Poids moyen (g)', d: 0, std: l => l.std.poids, reel: l => (l.poidsEstime ? null : l.poids), est: l => l.poids, nom: 'Pesée', points: true },
    { id: '#g-mortalite', titre: 'Mortalité cumulée (%)', d: 2, std: l => l.std.mortalite, reel: l => (l.age ? l.mortCumul : null), nom: 'Réelle' },
    { id: '#g-ic', titre: 'IC (kg aliment / kg vif)', d: 2, std: l => l.std.ic, reel: l => l.ic, nom: 'Réel (jours de pesée)', points: true }
  ];

  function pas(max) {
    const b = max / 4, p = 10 ** Math.floor(Math.log10(b));
    return [1, 2, 2.5, 5, 10].map(k => k * p).find(x => x >= b);
  }

  function dessiner() {
    for (const g of GRAPHES) {
      const f = $(g.id), W = Math.max(260, Math.round(f.clientWidth || 380)), H = 250;
      const m = { g: 42, d: 12, h: 10, b: 32 };
      const L = resultat.lignes;
      const max = Math.max(...L.flatMap(l => [g.std(l), g.reel(l), g.est ? g.est(l) : 0]).map(v => v || 0)) * 1.04;
      const p = pas(max), haut = Math.ceil(max / p) * p;
      const x = a => m.g + a / C.AGE_MAX * (W - m.g - m.d), y = v => H - m.b - v / haut * (H - m.h - m.b);
      const trace = fn => L.filter(l => fn(l) !== null).map((l, i) => (i ? 'L' : 'M') + x(l.age).toFixed(1) + ' ' + y(fn(l)).toFixed(1)).join('');
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${g.titre} : lot comparé au standard. Les valeurs sont dans la fiche complète ci-dessous.` });

      for (let k = 0; k <= Math.round(haut / p); k++) {
        const v = k * p, t = svg('text', { x: m.g - 6, y: y(v) + 4, 'text-anchor': 'end' });
        t.textContent = v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
        s.append(svg('line', { x1: m.g, x2: W - m.d, y1: y(v), y2: y(v), stroke: k ? 'var(--trait)' : 'var(--trait-fort)' }), t);
      }
      for (let a = 0; a <= 40; a += 10) {
        const t = svg('text', { x: x(a), y: H - m.b + 16, 'text-anchor': 'middle' }); t.textContent = a; s.append(t);
      }
      const ta = svg('text', { x: (m.g + W - m.d) / 2, y: H - 3, 'text-anchor': 'middle' }); ta.textContent = 'Âge en jours'; s.append(ta);

      const trait = (d, extra) => svg('path', Object.assign({ d, fill: 'none', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, extra));
      const remplis = L.filter(l => (g.est || g.reel)(l) !== null); // voile léger sous la courbe du lot
      if (!g.points || g.est) if (remplis.length > 1) s.append(svg('path', { d: trace(g.est || g.reel) + `L${x(remplis[remplis.length - 1].age)} ${y(0)}L${x(remplis[0].age)} ${y(0)}Z`, fill: 'var(--reel)', opacity: 0.1 }));
      s.append(trait(trace(g.std), { stroke: 'var(--courbe-std)' }));
      if (g.est) s.append(trait(trace(g.est), { stroke: 'var(--reel)', 'stroke-dasharray': '2 5' }));
      if (!g.est) s.append(trait(trace(g.reel), { stroke: 'var(--reel)' })); // poids : la pesée est un point, l'estimation relie
      if (g.points) for (const l of L) if (g.reel(l) !== null) s.append(svg('circle', { cx: x(l.age), cy: y(g.reel(l)), r: 4.5, fill: 'var(--reel)', stroke: 'var(--papier)', 'stroke-width': 2 }));

      const curseur = svg('line', { y1: m.h, y2: H - m.b, stroke: 'var(--encre)', visibility: 'hidden' });
      s.append(curseur);
      const bulle = document.createElement('div'); bulle.className = 'bulle'; bulle.hidden = true;
      const montrer = e => {
        const r = s.getBoundingClientRect();
        const a = Math.round(((e.clientX - r.left) * W / r.width - m.g) / (W - m.g - m.d) * C.AGE_MAX);
        if (a < 0 || a > C.AGE_MAX) return cacher();
        const l = L[a], t = ['Jour ' + a], R = g.reel(l), S = g.std(l), E = g.est ? g.est(l) : null;
        if (R !== null) t.push(`${g.points ? 'Pesée' : 'Réelle'} : ${nb(R, g.d)}`.replace('Pesée', g.est ? 'Pesée' : 'Réel'));
        else if (E !== null) t.push('Estimé : ' + nb(E, g.d));
        if (S !== null) t.push('Standard : ' + nb(S, g.d));
        curseur.setAttribute('x1', x(a)); curseur.setAttribute('x2', x(a)); curseur.setAttribute('visibility', 'visible');
        bulle.textContent = t.join('\n'); bulle.hidden = false;
        const px = x(a) * r.width / W;
        bulle.style.top = s.offsetTop + 8 + 'px';
        bulle.style.left = (px > r.width / 2 ? px - bulle.offsetWidth - 8 : px + 8) + 'px';
      };
      const cacher = () => { bulle.hidden = true; curseur.setAttribute('visibility', 'hidden'); };
      s.addEventListener('pointermove', montrer); s.addEventListener('pointerdown', montrer); s.addEventListener('pointerleave', cacher);

      const cap = document.createElement('figcaption'); cap.textContent = g.titre;
      const leg = document.createElement('div'); leg.className = 'legende';
      const cle = (nom, attrs, point) => {
        const sp = document.createElement('span'), i = svg('svg', { viewBox: '0 0 24 10', 'aria-hidden': 'true' }, svg('line', Object.assign({ x1: 1, x2: 23, y1: 5, y2: 5, 'stroke-width': 2 }, attrs)));
        if (point) i.append(svg('circle', { cx: 12, cy: 5, r: 4, fill: 'var(--reel)' }));
        sp.append(i, nom); return sp;
      };
      leg.append(cle(g.nom, { stroke: g.est ? 'none' : 'var(--reel)' }, g.points));
      if (g.est) leg.append(cle('Estimé', { stroke: 'var(--reel)', 'stroke-dasharray': '2 5' }));
      leg.append(cle('Standard', { stroke: 'var(--courbe-std)' }));
      f.replaceChildren(cap, leg, s, bulle);
    }
  }

  /* ---------- Fichiers ---------- */
  function telecharger(nom, contenu, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenu], { type }));
    a.download = nom;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  const cleLot = l => [l.ferme, l.lot, l.date].join('|').trim().toLowerCase();

  async function importer(f) {
    try {
      const t = await f.text();
      let lots;
      if (/^\s*[\[{]/.test(t.replace(/^\ufeff/, ''))) {
        const d = JSON.parse(t.replace(/^\ufeff/, ''));
        lots = Array.isArray(d) ? d : d.lots || [d];
        if (!lots.length || !lots.every(l => l && typeof l.jours === 'object')) throw new Error("ce JSON n'est pas une sauvegarde de cette application");
      } else lots = [C.lireCSV(t)];
      lots = lots.map(C.normaliser); // tout est validé avant de toucher aux données

      let faits = 0, dernierId = null;
      for (const l of lots) {
        const k = etat.lots.findIndex(x => (l.id && x.id === l.id) || (cleLot(l) !== '||' && cleLot(x) === cleLot(l)));
        if (k >= 0) {
          if (!confirm(`« ${nomLot(etat.lots[k])} » existe déjà. Le remplacer par la version du fichier ?`)) continue;
          l.id = etat.lots[k].id; etat.lots[k] = l;
        } else { l.id = l.id || idNeuf(); etat.lots.push(l); }
        faits++; dernierId = l.id;
      }
      if (!faits) return dire('Import annulé, rien n\'a changé.');
      // retire le lot vide de départ s'il n'a jamais servi
      etat.lots = etat.lots.filter(x => x.id === dernierId || Object.keys(x.jours).length || x.ferme || x.lot || x.date || x.effectif);
      etat.actif = dernierId;
      enregistrer(); jour = jourParDefaut(); afficher(); plierSiRemplie(); centrerFrise();
      dire(faits > 1 ? `${faits} lots importés.` : 'Lot importé.');
    } catch (e) {
      dire(`Import impossible : ${e instanceof SyntaxError ? 'le fichier JSON est abîmé' : e.message}. Tes données n'ont pas changé.`);
    }
  }

  /* ---------- Démarrage ---------- */
  etat = charger();
  construireTable();
  construireFrise();
  poserTheme(document.documentElement.dataset.theme === 'clair');
  jour = jourParDefaut();

  document.querySelectorAll('#entete input').forEach(i => {
    const c = i.dataset.champ;
    i.addEventListener('input', () => {
      let v = i.value;
      if (c === 'effectif') {
        v = C.lireNombre(v, true);
        if (Number.isNaN(v) || v === 0) { i.setAttribute('aria-invalid', 'true'); return; }
      }
      i.removeAttribute('aria-invalid');
      lot()[c] = v;
      if (c === 'date') jour = jourParDefaut();
      enregistrer(); afficher(i);
    });
    if (c === 'effectif') i.addEventListener('blur', () => quitter(i, lot().effectif, 'il faut un nombre entier supérieur à 0.'));
  });
  document.querySelectorAll('#quotidien input').forEach(i => {
    const c = i.dataset.champ;
    i.addEventListener('input', () => saisirJour(jour, c, i));
    i.addEventListener('blur', () => quitter(i, (lot().jours[jour] || {})[c], AIDE[c]));
  });
  document.querySelectorAll('[data-pas]').forEach(b => b.addEventListener('click', () => {
    const i = $('#q-morts');
    i.value = Math.max(0, ((lot().jours[jour] || {}).morts || 0) + Number(b.dataset.pas));
    saisirJour(jour, 'morts', i);
  }));
  $('#plier').addEventListener('click', () => plier(!replie));
  $('#theme').addEventListener('click', () => {
    const clair = document.documentElement.dataset.theme !== 'clair';
    poserTheme(clair);
    try { localStorage.setItem(CLE_THEME, clair ? 'clair' : 'sombre'); } catch (e) { /* choix non mémorisé */ }
  });
  $('#jour-prec').addEventListener('click', () => allerAu(jour - 1));
  $('#jour-suiv').addEventListener('click', () => allerAu(jour + 1));
  $('#choix-lot').addEventListener('change', e => { etat.actif = e.target.value; enregistrer(); jour = jourParDefaut(); afficher(); plierSiRemplie(); centrerFrise(); });
  $('#nouveau-lot').addEventListener('click', () => {
    const l = lotVide(lot());
    etat.lots.push(l); etat.actif = l.id; jour = 0;
    enregistrer(); afficher(); plier(false); centrerFrise();
    $('#entete [data-champ=lot]').focus();
  });
  $('#supprimer').addEventListener('click', () => {
    if (!confirm(`Supprimer définitivement « ${nomLot(lot())} » de cet appareil ?`)) return;
    etat.lots = etat.lots.filter(l => l.id !== etat.actif);
    if (!etat.lots.length) etat.lots.push(lotVide());
    etat.actif = etat.lots[0].id;
    enregistrer(); jour = jourParDefaut(); afficher(); plierSiRemplie(); centrerFrise(); dire('Lot supprimé.');
  });
  $('#exp-json').addEventListener('click', () => telecharger(`suivi-poulets-${aujourdhui()}.json`, JSON.stringify({ application: 'suivi-poulets', version: 1, lots: etat.lots }, null, 2), 'application/json'));
  $('#exp-csv').addEventListener('click', () => {
    const n = (lot().lot || 'sans-numero').normalize('NFD').replace(/[^\w-]+/g, '-');
    telecharger(`fiche-lot-${n}-${aujourdhui()}.csv`, C.versCSV(lot()), 'text/csv;charset=utf-8');
  });
  $('#importer').addEventListener('click', () => $('#fichier').click());
  $('#fichier').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importer(f); });
  $('#imprimer').addEventListener('click', () => window.print());

  // Deux onglets ouverts : on reprend la version la plus récente au lieu de l'écraser.
  window.addEventListener('storage', e => { if (e.key === CLE && e.newValue) { etat = charger(); afficher(); } });
  let largeur = innerWidth;
  window.addEventListener('resize', () => { if (innerWidth !== largeur) { largeur = innerWidth; dessiner(); centrerFrise(); } });

  afficher(); plierSiRemplie(); centrerFrise();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const dejaInstallee = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!dejaInstallee) return;
      // Les saisies sont déjà enregistrées : on recharge, sauf si quelqu'un est en train d'écrire.
      if (document.activeElement && document.activeElement.matches('input, select')) dire('Nouvelle version prête. Elle apparaîtra à la prochaine ouverture.');
      else location.reload();
    });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
