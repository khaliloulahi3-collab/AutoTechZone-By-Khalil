/* Espace admin : ajout / suppression des photos des produits et services (stockées dans Netlify Blobs). */
(function () {
    'use strict';
    const $ = (s) => document.querySelector(s);
    const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const CLE = 'atz-admin-mdp';
    let mdp = '';
    try { mdp = sessionStorage.getItem(CLE) || ''; } catch { /* ignoré */ }

    const ERREURS = {
        mot_de_passe_incorrect: 'Mot de passe incorrect.',
        mot_de_passe_non_configure: 'Le mot de passe admin n\'est pas encore configuré dans Netlify (variable ADMIN_PASSWORD), ou le site n\'a pas été republié depuis.',
        format_non_accepte: 'Format non accepté (JPG, PNG ou WebP uniquement).',
        fichier_trop_lourd: 'Photo trop lourde.',
        photo_invalide: 'Cette photo ne peut pas être choisie comme photo principale.',
        trop_de_photos: 'Ce produit a déjà 40 photos ajoutées : supprimez-en avant d\'en ajouter.',
        fiche_invalide: 'Le nom et la catégorie sont obligatoires.',
        id_invalide: 'Produit introuvable.',
        catalogue_trop_gros: 'Trop de modifications enregistrées : contactez votre prestataire.',
    };
    const msgErreur = (code) => ERREURS[code] || 'Une erreur est survenue (' + (code || 'inconnue') + '). Réessayez.';

    function toast(msg) {
        const t = $('#toast'); t.textContent = msg; t.classList.remove('opacity-0');
        clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('opacity-0'), 3000);
    }
    async function api(method, params, body, headers) {
        const r = await fetch('/api/photos' + (params ? '?' + new URLSearchParams(params) : ''), {
            method, body, headers: Object.assign({ Authorization: 'Bearer ' + mdp }, headers || {}), cache: 'no-store',
        });
        let data = null; try { data = await r.json(); } catch { /* réponse non JSON */ }
        if (!r.ok) { const err = new Error((data && data.erreur) || ('http_' + r.status)); err.status = r.status; throw err; }
        return data;
    }

    /* ---------- Connexion ---------- */
    async function verifier() {
        try { await api('GET', { check: 1 }); return true; }
        catch (e) {
            const p = $('#erreur-connexion');
            p.textContent = e.status === 404 ? 'L\'espace admin n\'est pas encore actif sur cette version du site (fonctions Netlify absentes).' : msgErreur(e.message);
            p.classList.remove('hidden');
            return false;
        }
    }
    async function afficherAdmin() {
        $('#ecran-connexion').classList.add('hidden');
        $('#onglets').classList.remove('hidden');
        $('#deconnexion').classList.remove('hidden');
        await chargerCatalogue();
        let o = 'produits'; try { o = sessionStorage.getItem('atz-admin-onglet') || o; } catch { /* ignoré */ }
        onglet(o);
    }
    function onglet(nom) {
        $('#ecran-produits').classList.toggle('hidden', nom !== 'produits');
        $('#ecran-admin').classList.toggle('hidden', nom !== 'photos');
        $('#ecran-annonces').classList.toggle('hidden', nom !== 'annonces');
        if (nom === 'annonces') window.dispatchEvent(new Event('atz-onglet-annonces'));
        document.querySelectorAll('.onglet').forEach(b => {
            const actif = b.dataset.onglet === nom;
            b.className = 'onglet px-4 py-2 rounded-lg font-semibold ' + (actif ? 'bg-blue-900 text-white' : 'bg-white text-blue-900 hover:bg-blue-50');
            b.setAttribute('aria-selected', actif);
        });
        try { sessionStorage.setItem('atz-admin-onglet', nom); } catch { /* ignoré */ }
        if (nom === 'photos') { remplirListe(); charger(); }
    }
    document.querySelectorAll('.onglet').forEach(b => b.addEventListener('click', () => onglet(b.dataset.onglet)));
    $('#form-connexion').addEventListener('submit', async (e) => {
        e.preventDefault();
        $('#erreur-connexion').classList.add('hidden');
        mdp = $('#mdp').value;
        if (await verifier()) { try { sessionStorage.setItem(CLE, mdp); } catch { /* ignoré */ } afficherAdmin(); }
    });
    $('#deconnexion').addEventListener('click', () => { try { sessionStorage.removeItem(CLE); } catch { /* ignoré */ } location.reload(); });

    /* ---------- Liste des produits ---------- */
    const ENTREES = [];
    let ecouteSelect = false;
    function remplirListe() {
        const sel = $('#choix-produit');
        const avant = sel.value;
        sel.innerHTML = ''; ENTREES.length = 0;
        const groupes = {};
        LISTE.forEach(p => {
            const fixes = p.galerie ? p.galerie : (p.image ? [p.image] : []);
            (groupes[CATEGORIES[p.categorie] || 'Autres'] = groupes[CATEGORIES[p.categorie] || 'Autres'] || []).push({ id: p.id, nom: p.nom, page: ATZ.lien(p), fixes });
        });
        groupes['Services'] = SERVICES.map(s => ({ id: 'service-' + s.id, nom: s.nom, page: '/services/' + s.id + '/', fixes: [], illustration: s.image }));
        Object.entries(groupes).forEach(([g, items]) => {
            const og = document.createElement('optgroup'); og.label = g;
            items.forEach(it => { ENTREES.push(it); const o = document.createElement('option'); o.value = it.id; o.textContent = it.nom; og.appendChild(o); });
            sel.appendChild(og);
        });
        const dernier = avant || (() => { try { return sessionStorage.getItem('atz-admin-produit'); } catch { return null; } })();
        if (dernier && ENTREES.some(x => x.id === dernier)) sel.value = dernier;
        if (ecouteSelect) return; ecouteSelect = true;
        sel.addEventListener('change', () => { try { sessionStorage.setItem('atz-admin-produit', sel.value); } catch { /* ignoré */ } charger(); });
    }
    const courant = () => ENTREES.find(x => x.id === $('#choix-produit').value);

    /* ---------- Photos ---------- */
    async function charger() {
        const it = courant(); if (!it) return;
        $('#lien-fiche').href = it.page;
        const liste = $('#liste-photos');
        liste.innerHTML = '<p class="col-span-full text-gray-500">Chargement…</p>';
        let ajoutees = [], principale = '';
        try { const d = await api('GET', { id: it.id, frais: Date.now() }); ajoutees = d.photos || []; principale = d.principale || ''; }
        catch (e) { liste.innerHTML = `<p class="col-span-full text-red-600">${esc(msgErreur(e.message))}</p>`; return; }
        const norm = (u) => String(u || '').replace(/^\//, '');
        const chemin = (src) => (src.startsWith('http') ? src : '/' + norm(src));
        // Ordre affiché sur le site : la photo principale d'abord
        const toutes = it.fixes.map(src => ({ src: chemin(src), fixe: true }))
            .concat(ajoutees.map(p => ({ src: p.url, key: p.key })));
        const kp = principale ? toutes.findIndex(x => norm(x.src) === norm(principale)) : -1;
        const premiere = kp >= 0 ? kp : (it.illustration && ajoutees.length ? toutes.findIndex(x => !x.fixe) : 0);
        const boutonPrinc = (x, k) => (k === premiere
            ? '<span class="text-green-700 font-semibold"><i class="fas fa-star" aria-hidden="true"></i> Photo principale</span>'
            : `<button type="button" data-principale="${esc(x.src)}" class="text-blue-700 hover:underline"><i class="far fa-star" aria-hidden="true"></i> Mettre en photo principale</button>`);
        const cartes = toutes.map((x, k) => `
            <figure class="rounded-lg overflow-hidden ${k === premiere ? 'border-4 border-green-500' : (x.fixe ? 'border' : 'border-2 border-orange-300')} bg-white flex flex-col">
              <a href="${esc(x.src)}" target="_blank" rel="noopener"><img src="${esc(x.src)}" alt="" class="w-full h-32 object-cover" loading="lazy"></a>
              <figcaption class="p-2 text-xs space-y-1">
                <div class="flex justify-between items-center">
                  ${x.fixe ? '<span class="text-gray-500"><i class="fas fa-lock" aria-hidden="true"></i> Photo du site</span>' : '<span class="text-orange-700 font-semibold">Ajoutée</span>'}
                  ${x.fixe ? '' : `<button type="button" data-suppr="${esc(x.key)}" class="text-red-600 hover:underline"><i class="fas fa-trash" aria-hidden="true"></i> Supprimer</button>`}
                </div>
                <div>${boutonPrinc(x, k)}</div>
              </figcaption>
            </figure>`).join('');
        const illus = it.illustration && !ajoutees.length ? `
            <figure class="rounded-lg overflow-hidden border bg-gray-50">
              <img src="${esc(it.illustration)}" alt="" class="w-full h-32 object-cover opacity-70" loading="lazy">
              <figcaption class="text-xs text-gray-500 p-2">Image d'illustration (remplacée dès que vous ajoutez vos photos)</figcaption>
            </figure>` : '';
        liste.innerHTML = cartes + illus;
        const fixes = cartes, ajouts = '';
        $('#aucune-photo').classList.toggle('hidden', !!(fixes || illus || ajouts));
    }

    $('#liste-photos').addEventListener('click', async (e) => {
        const bp = e.target.closest('[data-principale]');
        if (bp) {
            const it = courant(); bp.disabled = true;
            try {
                await api('PUT', null, JSON.stringify({ id: it.id, url: bp.dataset.principale }), { 'Content-Type': 'application/json' });
                toast('Photo principale changée : déjà visible sur le site'); charger();
            } catch (err) { bp.disabled = false; toast(msgErreur(err.message)); }
            return;
        }
        const b = e.target.closest('[data-suppr]'); if (!b) return;
        if (!confirm('Supprimer définitivement cette photo du site ?')) return;
        b.disabled = true;
        try { await api('DELETE', { key: b.dataset.suppr }); toast('Photo supprimée'); charger(); }
        catch (err) { b.disabled = false; toast(msgErreur(err.message)); }
    });

    /* Réduit la photo (1600 px max, JPEG) avant l'envoi */
    async function reduire(fichier) {
        const MAX = 1600;
        let source;
        try { source = await createImageBitmap(fichier, { imageOrientation: 'from-image' }); }
        catch {
            source = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = URL.createObjectURL(fichier); });
        }
        const w = source.width, h = source.height, r = Math.min(1, MAX / Math.max(w, h));
        const c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(h * r);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(source, 0, 0, c.width, c.height);
        return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
    }

    $('#fichiers').addEventListener('change', async (e) => {
        const it = courant(); const fichiers = [...e.target.files]; e.target.value = '';
        if (!it || !fichiers.length) return;
        const prog = $('#progression'), barre = $('#barre'), txt = $('#texte-progression');
        prog.classList.remove('hidden');
        let ok = 0, ko = 0;
        for (let k = 0; k < fichiers.length; k++) {
            txt.textContent = `Envoi de la photo ${k + 1} sur ${fichiers.length}…`;
            barre.style.width = Math.round((k / fichiers.length) * 100) + '%';
            try {
                const blob = await reduire(fichiers[k]);
                await api('POST', null, blob, { 'Content-Type': 'image/jpeg', 'X-Produit': it.id });
                ok++;
            } catch (err) { ko++; toast(`${fichiers[k].name} : ${msgErreur(err.message === 'http_400' ? '' : err.message)}`); }
        }
        barre.style.width = '100%';
        txt.textContent = `${ok} photo${ok > 1 ? 's' : ''} ajoutée${ok > 1 ? 's' : ''}` + (ko ? ` · ${ko} échec${ko > 1 ? 's' : ''}` : '') + '. Elles sont déjà visibles sur la page du produit.';
        charger();
    });

    /* Glisser-déposer sur ordinateur */
    const zone = $('#zone-depot');
    ['dragover', 'dragenter'].forEach(ev => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('bg-blue-50'); }));
    ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, () => zone.classList.remove('bg-blue-50')));
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        const input = $('#fichiers'); const dt = new DataTransfer();
        [...e.dataTransfer.files].filter(f => f.type.startsWith('image/')).forEach(f => dt.items.add(f));
        input.files = dt.files; input.dispatchEvent(new Event('change'));
    });

    /* ================= PRODUITS : ajout, modification, suppression ================= */
    let MODIFS = { produits: {} };
    let LISTE = PRODUITS.slice();
    const ORIGINE = Object.fromEntries(PRODUITS.map(p => [p.id, p]));
    const fcfa = (n) => Number(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + ' FCFA';
    const prixTxt = (p) => (p.prix == null ? 'Prix sur demande' : (p.aPartirDe ? 'À partir de ' : '') + fcfa(p.prix));
    const versTexte = (d) => String(d || '').split(' · ').join('\n');
    const versLigne = (t) => String(t || '').split(/\n+/).map(x => x.trim()).filter(Boolean).join(' · ');

    async function chargerCatalogue() {
        try {
            const r = await fetch('/api/catalogue', { cache: 'no-store' });
            MODIFS = r.ok ? await r.json() : { produits: {} };
            if (!MODIFS.produits) MODIFS.produits = {};
        } catch { MODIFS = { produits: {} }; }
        LISTE = ATZ.appliquer(PRODUITS, MODIFS);
        listerProduits();
    }

    function etat(id) {
        const m = MODIFS.produits[id];
        if (!m) return null;
        if (m.supprime) return ['Retiré du site', 'bg-red-100 text-red-700'];
        if (m.nouveau) return ['Ajouté', 'bg-green-100 text-green-700'];
        return ['Modifié', 'bg-orange-100 text-orange-700'];
    }

    function listerProduits() {
        const q = ($('#recherche').value || '').toLowerCase().trim();
        const retires = Object.entries(MODIFS.produits).filter(([id, m]) => m.supprime && ORIGINE[id]).map(([id]) => ATZ.fusionner(ORIGINE[id], MODIFS.produits[id]));
        const tous = LISTE.concat(retires).filter(p => !q || (p.nom + ' ' + (CATEGORIES[p.categorie] || '')).toLowerCase().includes(q));
        $('#liste-produits').innerHTML = tous.map(p => {
            const e = etat(p.id);
            return `<button type="button" data-editer="${esc(p.id)}" class="w-full text-left flex items-center gap-3 p-3 hover:bg-gray-50 ${e && e[0] === 'Retiré du site' ? 'opacity-60' : ''}">
                ${p.image ? `<img src="${esc(p.image.startsWith('http') || p.image.startsWith('/') ? p.image : '/' + p.image)}" alt="" class="w-14 h-14 object-cover rounded" loading="lazy">` : `<span class="w-14 h-14 rounded bg-blue-900 flex items-center justify-center"><i class="fas ${p.icone || ICONES[p.categorie] || 'fa-box'} text-orange-400" aria-hidden="true"></i></span>`}
                <span class="flex-1 min-w-0"><span class="block font-semibold truncate">${esc(p.nom)}</span>
                <span class="block text-sm text-gray-500">${esc(CATEGORIES[p.categorie] || '')} · ${esc(prixTxt(p))}</span></span>
                ${e ? `<span class="text-xs font-semibold px-2 py-1 rounded ${e[1]}">${e[0]}</span>` : ''}
                <i class="fas fa-pen text-gray-400" aria-hidden="true"></i></button>`;
        }).join('') || '<p class="p-4 text-gray-500">Aucun produit trouvé.</p>';
    }
    $('#recherche').addEventListener('input', listerProduits);

    /* ---------- Formulaire ---------- */
    let edite = null; // { id, nouveau }
    const selCat = $('#f-categorie');
    selCat.innerHTML = Object.entries(CATEGORIES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');

    function ouvrirForm(id) {
        const orig = id ? ORIGINE[id] : null;
        const m = id ? MODIFS.produits[id] : null;
        const p = id ? (orig ? ATZ.fusionner(orig, m) : ATZ.appliquer([], MODIFS).find(x => x.id === id)) : { nom: '', categorie: 'ordinateurs', prix: null, description: '', badge: 'Nouveau' };
        edite = { id, nouveau: !orig };
        $('#titre-form').textContent = id ? 'Modifier le produit' : 'Nouveau produit';
        $('#f-nom').value = p.nom || '';
        selCat.value = p.categorie in CATEGORIES ? p.categorie : Object.keys(CATEGORIES)[0];
        $('#f-badge').value = p.badge || '';
        $('#f-prix').value = p.prix == null ? '' : p.prix;
        $('#f-apartir').checked = !!p.aPartirDe;
        $('#f-description').value = versTexte(p.description);
        $('#erreur-form').classList.add('hidden');
        const retire = !!(m && m.supprime);
        const info = $('#etat-form');
        info.classList.toggle('hidden', !retire && !(m && !m.nouveau));
        info.className = 'text-sm rounded-lg px-3 py-2 ' + (retire ? 'bg-red-50 text-red-700' : 'bg-orange-50 text-orange-800') + (retire || (m && !m.nouveau) ? '' : ' hidden');
        info.textContent = retire ? 'Ce produit est retiré du site : les visiteurs ne le voient plus.' : 'Ce produit a été modifié depuis l’espace admin.';
        $('#btn-origine').classList.toggle('hidden', !(orig && m && !m.supprime));
        $('#btn-retablir').classList.toggle('hidden', !retire);
        $('#btn-supprimer').classList.toggle('hidden', !id || retire);
        $('#btn-photos-produit').classList.toggle('hidden', !id);
        $('#btn-voir').classList.toggle('hidden', !id || retire);
        if (id) $('#btn-voir').href = ATZ.lien(Object.assign({ id }, edite.nouveau ? { nouveau: true } : {}));
        $('#fenetre-produit').classList.remove('hidden');
        $('#f-nom').focus();
    }
    function fermerForm() { $('#fenetre-produit').classList.add('hidden'); edite = null; }
    $('#fermer-form').addEventListener('click', fermerForm);
    $('#fenetre-produit').addEventListener('click', (e) => { if (e.target.id === 'fenetre-produit') fermerForm(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && edite) fermerForm(); });
    $('#liste-produits').addEventListener('click', (e) => { const b = e.target.closest('[data-editer]'); if (b) ouvrirForm(b.dataset.editer); });
    $('#btn-nouveau').addEventListener('click', () => ouvrirForm(null));

    async function enregistrer(id, fiche) {
        const r = await fetch('/api/catalogue', {
            method: 'PUT', cache: 'no-store',
            headers: { Authorization: 'Bearer ' + mdp, 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, fiche }),
        });
        let d = null; try { d = await r.json(); } catch { /* ignoré */ }
        if (!r.ok) throw new Error((d && d.erreur) || 'http_' + r.status);
        await chargerCatalogue();
        return d;
    }
    function erreurForm(msg) { const p = $('#erreur-form'); p.textContent = msg; p.classList.remove('hidden'); }
    const slug = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'produit';

    $('#form-produit').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nom = $('#f-nom').value.trim();
        if (!nom) return erreurForm('Indiquez le nom du produit.');
        const prixBrut = $('#f-prix').value.trim();
        const prix = prixBrut === '' ? null : Math.round(Number(prixBrut));
        if (prix !== null && (!Number.isFinite(prix) || prix < 0)) return erreurForm('Le prix doit être un nombre (en FCFA), sans espaces ni lettres.');
        const v = { nom, categorie: selCat.value, badge: $('#f-badge').value.trim(), prix, aPartirDe: $('#f-apartir').checked, description: versLigne($('#f-description').value) };
        const btn = $('#btn-enregistrer'); btn.disabled = true;
        try {
            let id = edite.id, fiche;
            if (!id) {
                id = slug(nom) + '-' + Date.now().toString(36).slice(-4);
                fiche = Object.assign({ nouveau: true, cree: new Date().toISOString() }, v);
            } else if (edite.nouveau) {
                fiche = Object.assign({}, MODIFS.produits[id], v);
            } else {
                const o = ORIGINE[id]; fiche = {};
                const norm = { nom: o.nom, categorie: o.categorie, badge: o.badge || '', prix: o.prix == null ? null : o.prix, aPartirDe: !!o.aPartirDe, description: o.description || '' };
                Object.keys(v).forEach(k => { if (v[k] !== norm[k]) fiche[k] = v[k]; });
                if (!Object.keys(fiche).length) fiche = null;
            }
            await enregistrer(id, fiche);
            toast(edite.id ? 'Produit enregistré : déjà visible sur le site' : 'Produit ajouté : ajoutez-lui des photos');
            if (!edite.id) { fermerForm(); ouvrirForm(id); } else fermerForm();
        } catch (err) { erreurForm(msgErreur(err.message)); }
        finally { btn.disabled = false; }
    });

    $('#btn-supprimer').addEventListener('click', async () => {
        if (!edite || !edite.id) return;
        const nom = $('#f-nom').value;
        const msg = edite.nouveau ? `Supprimer définitivement « ${nom} » ? (Ses photos ajoutées restent dans l'onglet Photos.)` : `Retirer « ${nom} » du site ? Vous pourrez le remettre plus tard.`;
        if (!confirm(msg)) return;
        try {
            await enregistrer(edite.id, edite.nouveau ? null : Object.assign({}, MODIFS.produits[edite.id], { supprime: true }));
            toast(edite.nouveau ? 'Produit supprimé' : 'Produit retiré du site'); fermerForm();
        } catch (err) { erreurForm(msgErreur(err.message)); }
    });
    $('#btn-retablir').addEventListener('click', async () => {
        const m = Object.assign({}, MODIFS.produits[edite.id]); delete m.supprime;
        try { await enregistrer(edite.id, Object.keys(m).length ? m : null); toast('Produit remis sur le site'); fermerForm(); }
        catch (err) { erreurForm(msgErreur(err.message)); }
    });
    $('#btn-origine').addEventListener('click', async () => {
        if (!confirm('Annuler toutes les modifications de ce produit et revenir à la version d’origine ?')) return;
        try { await enregistrer(edite.id, null); toast('Version d’origine rétablie'); fermerForm(); }
        catch (err) { erreurForm(msgErreur(err.message)); }
    });
    $('#btn-photos-produit').addEventListener('click', () => {
        const id = edite.id; fermerForm();
        try { sessionStorage.setItem('atz-admin-produit', id); } catch { /* ignoré */ }
        onglet('photos'); $('#choix-produit').value = id; charger();
    });

    /* Reconnexion automatique pendant la session */
    if (mdp) verifier().then(ok => { if (ok) afficherAdmin(); else { mdp = ''; } });
})();
