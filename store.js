/* Couche de données commune au site et à l'outil de gestion.
   - Mode démo : localStorage (même navigateur seulement).
   - Mode en ligne : Supabase (si config.js est rempli). */
(function () {
  const C = window.LEXPRESS || {};
  const online = !!(C.supabaseUrl && C.supabaseKey && window.supabase);
  const sb = online ? window.supabase.createClient(C.supabaseUrl, C.supabaseKey) : null;

  /* ---------- mode démo ---------- */
  const K = 'lexpress_site_';
  const ld = (k, d) => { try { return JSON.parse(localStorage.getItem(K + k)) ?? d; } catch (e) { return d; } };
  const sv = (k, v) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch (e) {} };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const demoList = (t) => ld(t, []);
  const demoAdd = (t, row) => {
    const l = demoList(t);
    const def = t === 'avis' ? { approuve: false } : t === 'actualites' ? { publie: true } : t === 'offres' ? {} : t === 'clients' ? { statut: 'nouvelle', abonne: true } : { statut: 'nouvelle' };
    const r = { id: uid(), created_at: new Date().toISOString(), ...def, ...row }; l.unshift(r); sv(t, l); return r; };
  const demoUpd = (t, id, patch) => { const l = demoList(t).map(r => r.id === id ? { ...r, ...patch } : r); sv(t, l); };
  const demoDel = (t, id) => sv(t, demoList(t).filter(r => r.id !== id));

  const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  async function list(table, opts = {}) {
    if (!online) {
      let l = demoList(table);
      if (opts.approvedOnly) l = l.filter(r => r.approuve);
      if (opts.publishedOnly) l = l.filter(r => r.publie);
      return l;
    }
    let q = sb.from(table).select('*').order('created_at', { ascending: false }).limit(opts.limit || 200);
    if (opts.approvedOnly) q = q.eq('approuve', true);
    if (opts.publishedOnly) q = q.eq('publie', true);
    return chk(await q);
  }
  async function add(table, row) {
    if (!online) return demoAdd(table, row);
    chk(await sb.from(table).insert(row)); return row;
  }
  async function upd(table, id, patch) {
    if (!online) return demoUpd(table, id, patch);
    chk(await sb.from(table).update(patch).eq('id', id));
  }
  async function del(table, id) {
    if (!online) return demoDel(table, id);
    chk(await sb.from(table).delete().eq('id', id));
  }

  window.Store = {
    online,
    /* Menu publié (une seule ligne, id = 1) */
    async getMenu() {
      if (!online) return ld('menu', null);
      const d = chk(await sb.from('menu_publie').select('data,updated_at').eq('id', 1).maybeSingle());
      return d ? d.data : null;
    },
    async publishMenu(data) {
      data = { ...data, publie_le: new Date().toISOString() };
      if (!online) { sv('menu', data); return; }
      chk(await sb.from('menu_publie').upsert({ id: 1, data, updated_at: new Date().toISOString() }));
    },
    reservations: { list: o => list('reservations', o), add: r => add('reservations', r), update: (i, p) => upd('reservations', i, p), remove: i => del('reservations', i) },
    commandes:    { list: o => list('commandes', o),    add: r => add('commandes', r),    update: (i, p) => upd('commandes', i, p),    remove: i => del('commandes', i) },
    avis:         { list: o => list('avis', o),         add: r => add('avis', r),         update: (i, p) => upd('avis', i, p),         remove: i => del('avis', i) },
    actualites:   { list: o => list('actualites', o),   add: r => add('actualites', r),   update: (i, p) => upd('actualites', i, p),   remove: i => del('actualites', i) },
    clients:      { list: o => list('clients', o),      add: r => add('clients', r),      update: (i, p) => upd('clients', i, p),      remove: i => del('clients', i) },
    offres:       { list: o => list('offres', o) },

    /* Envoi d'une offre aux clients inscrits (fonction serveur « offre » ; rien n'est envoyé en mode démo) */
    async sendOffer(p) {
      if (!online) {
        const m = new Date().getMonth() + 1;
        const L = demoList('clients').filter(c => c.statut === 'membre' && c.abonne !== false &&
          (p.cible !== 'anniv' || (c.naissance && +c.naissance.slice(5, 7) === m)));
        const nb_email = L.filter(c => c.email).length, nb_sms = p.sms ? L.filter(c => /^(0[67]|\+|00)/.test(String(c.tel || '').replace(/[^\d+]/g, ''))).length : 0;
        demoAdd('offres', { sujet: p.sujet, message: p.message, cible: p.cible, nb_email, nb_sms });
        return { demo: true, email: nb_email, sms: nb_sms };
      }
      const { data, error } = await sb.functions.invoke('offre', { body: p });
      if (error) throw new Error(error.message);
      return data;
    },

    /* Données de l'outil partagées entre les comptes (table « gestion ») */
    gestion: {
      async load() {
        return chk(await sb.from('gestion').select('cle,data,updated_at,updated_by'));
      },
      /* Enregistre si personne d'autre n'a modifié entre-temps ; sinon renvoie { conflit: true } */
      async save(cle, data, known, by) {
        const now = new Date().toISOString();
        if (!known) {
          const { error } = await sb.from('gestion').insert({ cle, data, updated_at: now, updated_by: by });
          if (error) { if (error.code === '23505') return { conflit: true }; throw new Error(error.message); }
          return { updated_at: now };
        }
        const rows = chk(await sb.from('gestion').update({ data, updated_at: now, updated_by: by })
          .eq('cle', cle).eq('updated_at', known).select('updated_at'));
        return rows.length ? { updated_at: rows[0].updated_at } : { conflit: true };
      }
    },

    /* Compte connecté : e-mail, nom et rôle (admin | gerant) */
    async me() {
      if (!online) return { email: 'demo', nom: 'Mode démonstration', role: 'admin', demo: true };
      const { data } = await sb.auth.getSession(); const u = data.session && data.session.user;
      if (!u) return null;
      const p = chk(await sb.from('profils').select('nom,role').eq('user_id', u.id).maybeSingle());
      return p ? { id: u.id, email: u.email, nom: p.nom || u.email, role: p.role } : { id: u.id, email: u.email, role: null };
    },
    async changePassword(pw) {
      if (!online) throw new Error('indisponible en mode démonstration');
      chk(await sb.auth.updateUser({ password: pw }));
    },
    /* Gestion des comptes (super admin) : list | create | password | delete */
    async comptes(action, p = {}) {
      if (!online) throw new Error('indisponible en mode démonstration');
      const { data, error } = await sb.functions.invoke('comptes', { body: { action, ...p } });
      if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch (e) {} throw new Error(m); }
      return data;
    },

    /* Photo d'un document manuscrit -> texte (fonction « transcrire », lecture par Claude) */
    async transcrire(images) {
      if (!online) throw new Error('disponible une fois la base de données reliée (voir LISEZMOI)');
      const { data, error } = await sb.functions.invoke('transcrire', { body: { images } });
      if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch (e) {} throw new Error(m); }
      return data;
    },

    /* Connexion (mode en ligne uniquement) */
    async session() { if (!online) return { demo: true }; const { data } = await sb.auth.getSession(); return data.session; },
    async login(email, password) { chk(await sb.auth.signInWithPassword({ email, password })); },
    async logout() { if (online) await sb.auth.signOut(); }
  };
})();
