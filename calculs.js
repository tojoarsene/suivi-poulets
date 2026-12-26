/* Référentiel de la fiche FISY FANARAHA-MASO + calculs. Aucun accès au DOM : testable avec Node. */
(function (racine) {
  'use strict';

  // [âge, mortalité cumulée %, aliment g/oiseau/jour, poids g, IC]
  const REFERENTIEL = [
    [0, null, null, 38, null], [1, 0.20, 14, 57, 0.23], [2, 0.35, 17, 73, 0.41],
    [3, 0.50, 21, 91, 0.55], [4, 0.65, 25, 111, 0.66], [5, 0.75, 29, 134, 0.75],
    [6, 0.85, 32, 160, 0.82], [7, 1.00, 35, 189, 0.88], [8, 1.10, 39, 220, 0.93],
    [9, 1.20, 44, 256, 0.97], [10, 1.30, 49, 294, 1.00], [11, 1.40, 53, 336, 1.04],
    [12, 1.50, 59, 381, 1.07], [13, 1.60, 64, 429, 1.09], [14, 1.70, 70, 480, 1.12],
    [15, 1.80, 75, 535, 1.14], [16, 1.90, 81, 593, 1.16], [17, 2.00, 87, 655, 1.19],
    [18, 2.10, 94, 719, 1.21], [19, 2.20, 100, 786, 1.23], [20, 2.30, 105, 856, 1.25],
    [21, 2.40, 112, 929, 1.27], [22, 2.50, 118, 1004, 1.29], [23, 2.60, 123, 1082, 1.31],
    [24, 2.70, 129, 1162, 1.33], [25, 2.80, 135, 1244, 1.35], [26, 2.90, 141, 1328, 1.37],
    [27, 3.00, 147, 1414, 1.39], [28, 3.10, 152, 1501, 1.41], [29, 3.20, 157, 1590, 1.43],
    [30, 3.30, 163, 1680, 1.45], [31, 3.40, 168, 1771, 1.47], [32, 3.50, 174, 1863, 1.50],
    [33, 3.60, 178, 1956, 1.51], [34, 3.70, 183, 2050, 1.53], [35, 3.80, 188, 2144, 1.55],
    [36, 4.00, 192, 2239, 1.57], [37, 4.20, 197, 2334, 1.59], [38, 4.30, 200, 2429, 1.61],
    [39, 4.40, 204, 2524, 1.63], [40, 4.50, 207, 2621, 1.65]
  ].map(([age, mortalite, aliment, poids, ic]) => ({ age, mortalite, aliment, poids, ic }));

  const AGE_MAX = 40;
  const existe = v => v !== null && v !== undefined;

  /* Accepte « 12,5 », « 12.5 », « 1 250 ». Rend null si vide, NaN si invalide ou négatif. */
  function lireNombre(texte, entier) {
    const t = String(texte ?? '').replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
    if (t === '') return null;
    if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return NaN;
    const n = Number(t);
    return entier && !Number.isInteger(n) ? NaN : n;
  }

  function dateDuJour(dateEntree, age) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateEntree || '')) return null;
    const d = new Date(dateEntree + 'T00:00:00Z');
    if (isNaN(d)) return null;
    d.setUTCDate(d.getUTCDate() + age);
    return d.toISOString().slice(0, 10);
  }

  function ageAu(dateEntree, dateISO) {
    const a = Date.parse(dateEntree + 'T00:00:00Z'), b = Date.parse(dateISO + 'T00:00:00Z');
    return isNaN(a) || isNaN(b) ? null : Math.round((b - a) / 864e5);
  }

  /* 7,8,9,12 -> « J7–J9, J12 » */
  function plages(jours) {
    const r = [];
    for (const j of jours) {
      const p = r[r.length - 1];
      if (p && p[1] === j - 1) p[1] = j; else r.push([j, j]);
    }
    return r.map(([a, b]) => (a === b ? 'J' + a : 'J' + a + '–J' + b)).join(', ');
  }

  function calculer(lot) {
    const N = lot.effectif > 0 ? lot.effectif : null;
    const jours = lot.jours || {};
    let dernier = -1;
    for (let a = 0; a <= AGE_MAX; a++) {
      const j = jours[a];
      if (j && (existe(j.morts) || existe(j.aliment) || existe(j.poids))) dernier = a;
    }

    let cumMorts = 0, cumAliment = 0, facteurIC = 1, dernierePesee = null;
    const sansMorts = [], sansAliment = [];

    const lignes = REFERENTIEL.map(std => {
      const age = std.age, s = jours[age] || {};
      const l = {
        age, std, date: dateDuJour(lot.date, age),
        morts: s.morts ?? null, aliment: s.aliment ?? null, pesee: s.poids ?? null, note: s.note || '',
        actif: age <= dernier,
        cumMorts: null, vivants: null, mortJour: null, mortCumul: null, ecartMort: null,
        cumAliment: null, alimentOiseau: null,
        poids: null, poidsEstime: false, ecartPoids: null, ecartPoidsPct: null,
        biomasse: null, ic: null, ecartIC: null, alimentPrevu: null
      };
      const debutJour = N === null ? null : Math.max(0, N - cumMorts);
      if (!l.actif) {
        if (debutJour !== null && existe(std.aliment)) l.alimentPrevu = std.aliment * debutJour / 1000;
        return l;
      }

      if (age > 0 && l.morts === null) sansMorts.push(age);
      if (age > 0 && l.aliment === null) sansAliment.push(age);
      cumMorts += l.morts || 0;
      cumAliment += l.aliment || 0;
      l.cumMorts = cumMorts;
      l.cumAliment = cumAliment;
      if (N === null) return l;

      l.vivants = Math.max(0, N - cumMorts);
      l.mortJour = debutJour > 0 ? (l.morts || 0) / debutJour * 100 : null;
      l.mortCumul = cumMorts / N * 100;
      if (existe(std.mortalite)) l.ecartMort = l.mortCumul - std.mortalite;
      if (l.vivants > 0) {
        if (l.aliment !== null) l.alimentOiseau = l.aliment * 1000 / l.vivants;
        if (existe(std.aliment)) l.alimentPrevu = std.aliment * l.vivants / 1000;
      }

      if (l.pesee > 0) {
        l.poids = l.pesee;
        dernierePesee = age;
        if (l.vivants > 0) {
          l.biomasse = l.vivants * l.pesee / 1000;
          if (cumAliment > 0 && existe(std.ic)) {
            l.ic = cumAliment / l.biomasse;
            l.ecartIC = l.ic - std.ic;
            facteurIC = l.ic / std.ic; // recale les estimations suivantes sur le lot réel
          }
        }
      } else if (l.aliment !== null && cumAliment > 0 && l.vivants > 0 && existe(std.ic)) {
        l.biomasse = cumAliment / (std.ic * facteurIC);
        l.poids = l.biomasse * 1000 / l.vivants;
        l.poidsEstime = true;
      }
      if (l.poids !== null) {
        l.ecartPoids = l.poids - std.poids;
        l.ecartPoidsPct = l.ecartPoids / std.poids * 100;
      }
      return l;
    });

    const alertes = [];
    if (N !== null && cumMorts > N) alertes.push(`Le total des morts (${cumMorts}) dépasse l'effectif initial (${N}). Vérifie les saisies.`);
    if (sansAliment.length) alertes.push(`Aliment non saisi : ${plages(sansAliment)}. Le cumul, l'IC et le poids estimé sont sous-évalués tant que ces jours sont vides (mets 0 si rien n'a été distribué).`);
    if (sansMorts.length) alertes.push(`Mortalité non saisie : ${plages(sansMorts)}. Ces jours sont comptés à 0 mort.`);
    const peseesDouteuses = [], alimentsDouteux = [];
    for (const l of lignes) {
      if (l.pesee !== null && (l.pesee < l.std.poids / 4 || l.pesee > l.std.poids * 3)) peseesDouteuses.push(l.age);
      if (l.alimentOiseau !== null && l.std.aliment && l.alimentOiseau > l.std.aliment * 3) alimentsDouteux.push(l.age);
    }
    if (peseesDouteuses.length) alertes.push(`Pesée très loin du standard : ${plages(peseesDouteuses)}. Le poids se saisit en grammes, par poulet.`);
    if (alimentsDouteux.length) alertes.push(`Aliment plus de 3 fois supérieur au standard : ${plages(alimentsDouteux)}. L'aliment se saisit en kg pour tout le lot.`);

    return { lignes, dernier, dernierePesee, alertes };
  }

  /* Seuils d'appréciation : ok | surveiller | alerte */
  function etat(type, l) {
    if (type === 'mortalite') return l.ecartMort === null ? null : l.ecartMort <= 1e-9 ? 'ok' : l.ecartMort <= 1 ? 'surveiller' : 'alerte';
    if (type === 'poids') return l.ecartPoidsPct === null ? null : l.ecartPoidsPct >= -3 ? 'ok' : l.ecartPoidsPct >= -10 ? 'surveiller' : 'alerte';
    if (l.ic === null) return null;
    const p = l.ecartIC / l.std.ic * 100;
    // 5 % et non 3 : sur la fiche, aliment cumulé ÷ poids standard dépasse déjà l'IC standard de 4 % au jour 7
    return p <= 5 ? 'ok' : p <= 10 ? 'surveiller' : 'alerte';
  }

  /* ---------- Conseils : chacun part d'un constat chiffré dans les données du lot ---------- */

  // Seuils de déclenchement, à ajuster avec ton technicien ou ton vétérinaire.
  const SEUILS = {
    mortJourUrgence: 0.5,   // % de morts en un jour
    mortJourMultiple: 3,    // ou N fois la moyenne des 7 jours précédents
    mortMinimum: 3,         // en dessous, trop peu de morts pour conclure
    alimentBas: 0.90, alimentHaut: 1.10, // consommation / standard, sur 3 jours
    chuteAliment: 0.85,     // consommation du jour / veille
    joursSansPesee: 7
  };
  // Température de l'air visée à hauteur des poulets, °C (guide Cobb Broiler, chauffage à air pulsé)
  const TEMPERATURES = [[0, 33], [7, 30], [14, 27], [21, 24], [28, 21], [35, 19], [42, 18]];

  function temperatureVisee(age) {
    for (let i = 1; i < TEMPERATURES.length; i++) {
      const [a0, t0] = TEMPERATURES[i - 1], [a1, t1] = TEMPERATURES[i];
      if (age <= a1) return Math.round(t0 + (t1 - t0) * (age - a0) / (a1 - a0));
    }
    return TEMPERATURES[TEMPERATURES.length - 1][1];
  }

  const fr = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

  function conseils(lot, resultat, aujourdhui) {
    const { lignes, dernier } = resultat, out = [];
    const ajouter = (niveau, titre, constat, actions) => out.push({ niveau, titre, constat, actions });
    const ageReel = lot.date && aujourdhui ? ageAu(lot.date, aujourdhui) : null;
    const enCours = ageReel === null || (ageReel >= 0 && ageReel <= AGE_MAX);

    if (!(lot.effectif > 0)) {
      ajouter('prevoir', "Renseigne l'effectif initial", "Sans lui, aucun taux ni aucun conseil n'est possible.", []);
      return out;
    }

    if (dernier >= 0) {
      const d = lignes[dernier];

      // --- Mortalité ---
      const avant = lignes.slice(Math.max(1, dernier - 7), dernier).filter(l => l.mortJour !== null);
      const moyenne = avant.length >= 3 ? avant.reduce((s, l) => s + l.mortJour, 0) / avant.length : null;
      const pic = d.morts >= SEUILS.mortMinimum && d.mortJour !== null &&
        (d.mortJour >= SEUILS.mortJourUrgence || (moyenne > 0 && d.mortJour >= moyenne * SEUILS.mortJourMultiple));
      if (pic) {
        ajouter('urgent', 'Mortalité anormale : agis aujourd\'hui',
          `${d.morts} morts au jour ${d.age}, soit ${fr(d.mortJour, 2)} % en un jour` + (moyenne !== null ? ` (moyenne des jours précédents : ${fr(moyenne, 2)} %).` : '.'),
          ["Appelle ton vétérinaire et garde au frais quelques morts récents, il pourra les autopsier.",
            "Retire les morts tout de suite et isole les poulets abattus.",
            "Vérifie dans l'ordre : eau, température, air (odeur de gaz ou d'ammoniac), aliment.",
            "Ne donne pas d'antibiotique avant son avis."]);
      } else if (d.ecartMort > 0 && d.cumMorts >= SEUILS.mortMinimum) {
        ajouter(d.ecartMort > 1 ? 'urgent' : 'corriger', 'Mortalité cumulée au-dessus du standard',
          `${fr(d.mortCumul, 2)} % au jour ${d.age} pour un standard de ${fr(d.std.mortalite, 2)} %, soit environ ${fr(Math.max(1, Math.round(d.ecartMort * lot.effectif / 100)))} poulet(s) de trop.`,
          d.age <= 10
            ? ["Contrôle la chaleur la nuit, à hauteur des poussins : c'est le moment le plus risqué.",
              "Vérifie que chaque poussin trouve l'eau et l'aliment ; tâte quelques jabots, ils doivent être pleins et souples.",
              "Note la cause probable de chaque mort (écrasé, faible à l'arrivée, diarrhée) dans Remarque."]
            : ["Note la cause probable et l'endroit de chaque mort dans Remarque, pour repérer un point commun.",
              "Contrôle l'aération, la litière humide et la propreté de l'eau.",
              "Si la hausse continue deux jours de suite, appelle ton vétérinaire."]);
      }

      // --- Aliment, poids, IC : seulement si le cumul d'aliment est complet ---
      const complet = !lignes.slice(1, dernier + 1).some(l => l.aliment === null);
      const pes = resultat.dernierePesee !== null && resultat.dernierePesee > 0 ? lignes[resultat.dernierePesee] : null;
      let ratio = null;

      if (!complet) {
        ajouter('corriger', "Complète les jours d'aliment manquants", "Tant qu'il manque des quantités, l'IC et la consommation sont faux : les conseils sur ces points sont suspendus.", []);
      } else {
        const r = lignes.slice(Math.max(1, dernier - 2), dernier + 1).filter(l => l.alimentOiseau !== null);
        if (r.length) ratio = r.reduce((s, l) => s + l.alimentOiseau, 0) / r.reduce((s, l) => s + l.std.aliment, 0);
        const veille = dernier > 1 ? lignes[dernier - 1] : null;
        const chute = veille && veille.alimentOiseau > 0 && d.alimentOiseau !== null && d.alimentOiseau < veille.alimentOiseau * SEUILS.chuteAliment;

        if (chute) {
          ajouter('urgent', 'La consommation chute',
            `${fr(d.alimentOiseau)} g par poulet au jour ${d.age}, contre ${fr(veille.alimentOiseau)} g la veille, alors qu'elle devrait augmenter chaque jour.`,
            ["Vérifie l'eau en premier : un poulet qui ne boit pas ne mange pas.",
              "Cherche un coup de chaud ou de froid, un aliment moisi ou un changement d'aliment.",
              "Si rien ne l'explique ou si les poulets sont abattus, appelle ton vétérinaire : une baisse d'appétit précède souvent les morts."]);
        } else if (r.length >= 2 && ratio < SEUILS.alimentBas) {
          ajouter('corriger', 'Les poulets ne mangent pas assez',
            `Sur les ${r.length} derniers jours, ${fr((1 - ratio) * 100)} % de moins que le standard.`,
            ["Compte les mangeoires et les abreuvoirs : tous les poulets doivent pouvoir y accéder sans se battre.",
              "Contrôle le débit et la fraîcheur de l'eau.",
              "S'il fait chaud, distribue tôt le matin et le soir."]);
        } else if (r.length >= 2 && ratio > SEUILS.alimentHaut) {
          ajouter('corriger', "Beaucoup d'aliment distribué",
            `Sur les ${r.length} derniers jours, ${fr((ratio - 1) * 100)} % de plus que le standard.`,
            ["Regarde sous les mangeoires : l'aliment renversé compte dans l'IC mais ne nourrit personne.",
              "Règle le bord des mangeoires à hauteur du dos des poulets et ne les remplis pas à ras bord.",
              "Vérifie la pesée des sacs et la présence de rongeurs."]);
        }

        if (pes && pes.age >= 7 && pes.ic !== null && etat('ic', pes) !== 'ok') {
          const surplus = pes.ecartIC * pes.biomasse;
          ajouter(etat('ic', pes) === 'alerte' ? 'urgent' : 'corriger', "L'aliment est mal valorisé (IC élevé)",
            `IC de ${fr(pes.ic, 2)} au jour ${pes.age} pour un standard de ${fr(pes.std.ic, 2)} : environ ${fr(surplus)} kg d'aliment de plus que le standard pour le même poids.`,
            ["Réduis le gaspillage : hauteur des mangeoires, remplissage, rongeurs.",
              "Évite le froid la nuit : le poulet brûle alors l'aliment pour se chauffer.",
              "Vérifie que l'aliment correspond à l'âge (démarrage, croissance, finition) et qu'il est bien conservé."]);
        }
      }

      if (pes && etat('poids', pes) !== 'ok') {
        const prec = lignes.slice(1, pes.age).filter(l => l.pesee > 0).pop();
        const tendance = !prec ? '' : pes.ecartPoidsPct < prec.ecartPoidsPct - 1 ? ` Le retard se creuse (${fr(prec.ecartPoidsPct, 1)} % au jour ${prec.age}).`
          : pes.ecartPoidsPct > prec.ecartPoidsPct + 1 ? ` Le lot rattrape son retard (${fr(prec.ecartPoidsPct, 1)} % au jour ${prec.age}).` : '';
        const final = lignes[AGE_MAX].std.poids * (1 + pes.ecartPoidsPct / 100);
        ajouter(etat('poids', pes) === 'alerte' ? 'urgent' : 'corriger', 'Poids en retard',
          `${fr(pes.poids)} g au jour ${pes.age}, ${fr(-pes.ecartPoidsPct, 1)} % sous le standard.${tendance} Si l'écart reste le même : environ ${fr(final)} g au jour ${AGE_MAX} au lieu de ${fr(lignes[AGE_MAX].std.poids)} g.`,
          [complet && ratio !== null && ratio < 0.95
            ? "Le lot mange moins que le standard : commence par l'accès à l'eau et à l'aliment."
            : "Si la consommation est normale, cherche plutôt du côté du froid, du gaspillage, de la qualité de l'aliment ou d'une maladie.",
          "Trie les plus petits et donne-leur un accès facile à l'eau et à l'aliment.",
          "Décale la vente de quelques jours seulement si le prix couvre l'aliment supplémentaire."]);
      }

      // --- Pesée à faire ---
      const depuis = dernier - (resultat.dernierePesee || 0);
      if (enCours && depuis >= SEUILS.joursSansPesee) {
        ajouter('prevoir', 'Pèse un échantillon',
          pes ? `Dernière pesée il y a ${depuis} jours (jour ${pes.age}). Le poids affiché n'est qu'une estimation.` : `Aucune pesée depuis l'arrivée. Sans pesée, l'IC réel reste inconnu.`,
          [`Pèse ${d.vivants > 50 ? 'une cinquantaine de poulets' : 'tous les poulets'} pris au hasard à plusieurs endroits, sans choisir les plus gros, et saisis la moyenne en grammes.`,
            "Refais-le chaque semaine, à la même heure."]);
      }

      // --- Aliment à prévoir ---
      if (enCours && d.vivants > 0 && dernier < AGE_MAX) {
        const suite = lignes.slice(dernier + 1, dernier + 8);
        const besoin = suite.reduce((s, l) => s + l.std.aliment, 0) * d.vivants / 1000;
        ajouter('prevoir', `Prévois environ ${fr(besoin)} kg d'aliment`,
          `C'est le standard pour ${fr(d.vivants)} poulets, du jour ${suite[0].age} au jour ${suite[suite.length - 1].age}.` +
          (ratio !== null && Math.abs(ratio - 1) >= 0.03 ? ` Au rythme de ton lot, ce serait plutôt ${fr(besoin * ratio)} kg.` : ''), []);
      }
    }

    // --- Saisie en retard et température ---
    if (enCours && ageReel !== null) {
      if (ageReel - dernier > 1) {
        ajouter('corriger', 'Saisies en retard', dernier < 0 ? `Le lot en est au jour ${ageReel} et rien n'est encore saisi.` : `Le lot en est au jour ${ageReel}, la dernière saisie est celle du jour ${dernier}. Les conseils datent d'autant.`, []);
      }
      ajouter('prevoir', `Vise environ ${temperatureVisee(ageReel)} °C à hauteur des poulets`,
        `Repère du guide Cobb pour le jour ${ageReel}. Le comportement compte plus que le thermomètre.`,
        ["Serrés sous la source de chaleur et bruyants : ils ont froid.",
          "Loin de la source, bec ouvert ou somnolents : ils ont trop chaud.",
          "Bien répartis et actifs : c'est bon."]);
    }

    const rang = { urgent: 0, corriger: 1, prevoir: 2 };
    if (dernier > 0 && !out.some(c => c.niveau !== 'prevoir')) {
      out.unshift({ niveau: 'bon', titre: 'Rien à corriger pour le moment', constat: `D'après les saisies jusqu'au jour ${dernier}, aucun écart qui demande une action.`, actions: [] });
      rang.bon = -1;
    }
    return out.map((c, i) => [c, i]).sort((a, b) => rang[a[0].niveau] - rang[b[0].niveau] || a[1] - b[1]).map(x => x[0]);
  }

  /* ---------- CSV (séparateur ; et virgule décimale : s'ouvre tel quel dans Excel français) ---------- */
  const COLONNES = ['TAONA', 'DATY', 'MATY_ANDRO', 'MATY_TAMBA', 'MATY_ANDRO_%', 'MATY_TENA_IZY_%', 'MATY_STAND_%', 'ISA_VELONA',
    'SAKAFO_STAND_G', 'SAKAFO_TENA_IZY_KG', 'SAKAFO_TAMBATRA_KG', 'LANJA_STAND_G', 'LANJA_TENA_IZY_G', 'LANJA_KAJY_G',
    'IC_STAND', 'IC_TENA_IZY', 'FANAMARINANA'];
  const ENTETE = { FERME: 'ferme', SOUCHE: 'souche', DATY_NIDIRANA: 'date', ISA_NIDIRANA: 'effectif', LOT: 'lot' };

  function versCSV(lot) {
    const texte = v => {
      let t = String(v ?? '');
      if (/^[=+\-@\t]/.test(t)) t = "'" + t; // évite qu'un tableur l'exécute comme formule
      return /[;"\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const nb = (v, d) => (existe(v) ? String(d === undefined ? v : +v.toFixed(d)).replace('.', ',') : '');
    const out = Object.entries(ENTETE).map(([k, c]) => k + ';' + texte(lot[c]));
    out.push('', COLONNES.join(';'));
    for (const l of calculer(lot).lignes) {
      out.push([l.age, l.date || '', nb(l.morts), nb(l.cumMorts), nb(l.mortJour, 2), nb(l.mortCumul, 2), nb(l.std.mortalite), nb(l.vivants),
        nb(l.std.aliment), nb(l.aliment), nb(l.cumAliment, 3), l.std.poids, nb(l.pesee), l.poidsEstime ? nb(l.poids, 0) : '',
        nb(l.std.ic), nb(l.ic, 3), texte(l.note)].join(';'));
    }
    return '\ufeff' + out.join('\r\n') + '\r\n';
  }

  function lireCSV(source) {
    const t = source.replace(/^\ufeff/, '');
    const entete = t.split(/\r?\n/).find(x => /TAONA/.test(x)) || '';
    const sep = [';', ',', '\t'].sort((a, b) => entete.split(b).length - entete.split(a).length)[0];
    const lignes = [];
    let ligne = [], champ = '', cite = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (cite) {
        if (c === '"' && t[i + 1] === '"') { champ += '"'; i++; }
        else if (c === '"') cite = false;
        else champ += c;
      } else if (c === '"' && champ === '') cite = true;
      else if (c === sep) { ligne.push(champ); champ = ''; }
      else if (c === '\n') { ligne.push(champ); lignes.push(ligne); ligne = []; champ = ''; }
      else if (c !== '\r') champ += c;
    }
    ligne.push(champ); lignes.push(ligne);

    const net = v => String(v ?? '').trim().replace(/^'(?=[=+\-@\t])/, '');
    const lot = { jours: {} };
    let idx = null;
    for (const r of lignes) {
      const c0 = net(r[0]).toUpperCase();
      if (idx) {
        if (!/^\d+$/.test(c0)) continue;
        const v = nom => (idx[nom] === undefined ? '' : net(r[idx[nom]]));
        lot.jours[c0] = { morts: v('MATY_ANDRO'), aliment: v('SAKAFO_TENA_IZY_KG'), poids: v('LANJA_TENA_IZY_G'), note: v('FANAMARINANA') };
      } else if (r.some(x => net(x) === 'TAONA')) {
        idx = {};
        r.forEach((x, i) => { idx[net(x)] = i; });
      } else if (ENTETE[c0]) lot[ENTETE[c0]] = net(r[1]);
    }
    if (!idx || idx.MATY_ANDRO === undefined || idx.SAKAFO_TENA_IZY_KG === undefined) throw new Error("ce CSV n'a pas les colonnes de la fiche (TAONA, MATY_ANDRO, SAKAFO_TENA_IZY_KG…)");
    return lot;
  }

  /* Remet d'aplomb un lot importé ; lève une erreur sur une valeur illisible plutôt que de la perdre. */
  function normaliser(brut) {
    if (!brut || typeof brut !== 'object') throw new Error('lot illisible');
    const texte = v => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 300) : '');
    const nombre = (v, entier, nom) => {
      const n = lireNombre(v, entier);
      if (Number.isNaN(n)) throw new Error(`${nom} : valeur « ${v} » invalide`);
      return n;
    };
    let date = texte(brut.date).trim();
    const fr = date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // Excel peut reformater la date
    if (fr) date = `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}`;
    if (date && !dateDuJour(date, 0)) throw new Error(`date d'entrée « ${date} » invalide`);
    const lot = {
      id: texte(brut.id) || null, ferme: texte(brut.ferme), souche: texte(brut.souche), date,
      effectif: nombre(brut.effectif, true, 'effectif initial'), lot: texte(brut.lot), jours: {}
    };
    for (const [a, j] of Object.entries(brut.jours || {})) {
      if (!/^\d+$/.test(a) || +a > AGE_MAX || !j) continue;
      const r = {
        morts: nombre(j.morts, true, `J${a}, morts`), aliment: nombre(j.aliment, false, `J${a}, aliment`),
        poids: nombre(j.poids, false, `J${a}, pesée`), note: texte(j.note)
      };
      if (r.morts !== null || r.aliment !== null || r.poids !== null || r.note) lot.jours[+a] = r;
    }
    return lot;
  }

  const api = { REFERENTIEL, AGE_MAX, lireNombre, dateDuJour, ageAu, calculer, etat, conseils, temperatureVisee, versCSV, lireCSV, normaliser };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else racine.Calculs = api;
})(typeof self !== 'undefined' ? self : this);
