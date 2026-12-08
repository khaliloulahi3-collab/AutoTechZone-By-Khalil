/* Espace admin : modération des petites annonces, vendeurs, annonces pour les commerçants, import du catalogue. */
(function () {
    'use strict';
    const $ = (s, r) => (r || document).querySelector(s);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const mdp = () => { try { return sessionStorage.getItem('atz-admin-mdp') || ''; } catch { return ''; } };
    const prix = (p) => p == null ? 'Prix à discuter' : new Intl.NumberFormat('fr-FR').format(p).replace(/ | /g, ' ') + ' FCFA';
    const date = (iso) => iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '';
    const LIB = { attente: ['bg-yellow-100 text-yellow-800', 'À valider'], publiee: ['bg-green-100 text-green-800', 'En ligne'], refusee: ['bg-red-100 text-red-700', 'Refusée'], vendue: ['bg-blue-100 text-blue-900', 'Vendue'], expiree: ['bg-gray-200 text-gray-700', 'Expirée'] };
    const statutDe = (a) => a.statut === 'publiee' && a.expireLe && Date.parse(a.expireLe) < Date.now() ? 'expiree' : a.statut;
    const MAP_CAT = { informatique: 'informatique', telephones: 'telephones', accessoires: 'electronique', electromenager: 'electromenager', vehicules: 'vehicules', surcommande: 'pro' };

    let D = { annonces: [], comptes: [], signalements: [] }, CFG = null, vue = 'attente', charge = false;
    let filtre = { q: '', statut: '' }, marchandChoisi = '', photosForm = [];

    function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.opacity = '1'; clearTimeout(toast._t); toast._t = setTimeout(() => { t.style.opacity = '0'; }, 3500); }

    async function api(method, action, { body, headers, brut, params } = {}) {
        const h = Object.assign({ Authorization: 'Bearer ' + mdp() }, headers || {});
        let corps = body; if (body && !brut) { corps = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
        const qs = new URLSearchParams(Object.assign({ action }, params || {})).toString();
        const r = await fetch('/api/annonces?' + qs, { method, headers: h, body: corps, cache: 'no-store' });
        let d = {}; try { d = await r.json(); } catch { /* ignoré */ }
        if (!r.ok) throw new Error(d.erreur ? d.erreur.replace(/_/g, ' ') : 'Erreur ' + r.status);
        return d;
    }

    async function charger() {
        $('#vue-contenu').innerHTML = '<p class="text-gray-500"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Chargement…</p>';
        try {
            [D, CFG] = await Promise.all([api('GET', 'admin'), CFG ? Promise.resolve(CFG) : api('GET', 'config')]);
        } catch (e) { $('#vue-contenu').innerHTML = `<p class="text-red-600">${esc(e.message)}</p>`; return; }
        charge = true;
        $('#alerte-google').classList.toggle('hidden', !!D.googleClientId);
        compteurs(); afficher();
    }
    function compteurs() {
        const n = { attente: D.annonces.filter(a => a.statut === 'attente').length, signalements: D.signalements.length, toutes: D.annonces.length, comptes: D.comptes.length };
        document.querySelectorAll('#sous-onglets [data-n]').forEach(s => { const v = n[s.dataset.n]; s.textContent = v ? '(' + v + ')' : ''; });
        const b = $('#badge-attente'); b.textContent = n.attente + n.signalements; b.classList.toggle('hidden', !(n.attente + n.signalements));
    }
    const catNom = (id) => ((CFG && CFG.categories.find(c => c[0] === id)) || [])[1] || id;
    const vendeurDe = (uid) => D.comptes.find(c => c.uid === uid) || {};

    function afficher() {
        document.querySelectorAll('#sous-onglets .vue').forEach(b => { b.className = 'vue px-3 py-1.5 rounded-lg font-semibold text-sm ' + (b.dataset.vue === vue ? 'bg-blue-900 text-white' : 'bg-white text-blue-900 hover:bg-blue-50'); });
        const el = $('#vue-contenu');
        if (vue === 'attente') {
            const l = D.annonces.filter(a => a.statut === 'attente');
            el.innerHTML = l.length ? l.map(carteModeration).join('') : '<div class="bg-white rounded-xl shadow p-6 text-gray-500">Aucune annonce à valider. <i class="fas fa-check text-green-600" aria-hidden="true"></i></div>';
            l.forEach(a => detailler(a.id));
        } else if (vue === 'signalements') {
            el.innerHTML = D.signalements.length ? `<div class="bg-white rounded-xl shadow divide-y">${D.signalements.map((s, i) => `
<div class="p-4 flex flex-wrap gap-3 items-center"><div class="flex-1 min-w-[14rem]"><a href="/annonces/voir/?id=${esc(s.id)}" target="_blank" rel="noopener" class="font-semibold text-blue-900 hover:underline">${esc(s.titre)}</a><p class="text-sm">${esc(s.motif)}</p><p class="text-xs text-gray-500">${esc(date(s.date))}</p></div>
<button type="button" data-act="retirer" data-id="${esc(s.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-red-600 text-white">Retirer l'annonce</button>
<button type="button" data-act="traite" data-i="${i}" data-id="${esc(s.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100">Marquer comme traité</button></div>`).join('')}</div>` : '<div class="bg-white rounded-xl shadow p-6 text-gray-500">Aucun signalement.</div>';
        } else if (vue === 'toutes') {
            const q = filtre.q.toLowerCase();
            const l = D.annonces.filter(a => (!filtre.statut || statutDe(a) === filtre.statut) && (!q || (a.titre + ' ' + a.vendeur + ' ' + a.ville).toLowerCase().includes(q)));
            el.innerHTML = `<div class="flex flex-wrap gap-2 mb-3"><input id="f-q" type="search" value="${esc(filtre.q)}" placeholder="Rechercher (titre, vendeur, ville)…" class="flex-1 min-w-[12rem] px-3 py-2 border border-gray-300 rounded-lg">
<select id="f-statut" class="px-3 py-2 border border-gray-300 rounded-lg bg-white"><option value="">Tous les statuts</option>${Object.entries(LIB).map(([k, v]) => `<option value="${k}" ${filtre.statut === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select>
<button type="button" data-act="reindexer" class="px-3 py-2 rounded-lg bg-white text-sm text-blue-900" title="Reconstruit la liste à partir des annonces enregistrées">Reconstruire la liste</button></div>
<div class="bg-white rounded-xl shadow divide-y">${l.map(ligne).join('') || '<p class="p-4 text-gray-500">Aucune annonce.</p>'}</div>`;
            $('#f-q').addEventListener('input', (e) => { filtre.q = e.target.value; const pos = e.target.selectionStart; afficher(); const i = $('#f-q'); i.focus(); i.setSelectionRange(pos, pos); });
            $('#f-statut').addEventListener('change', (e) => { filtre.statut = e.target.value; afficher(); });
        } else if (vue === 'comptes') {
            el.innerHTML = `<div class="bg-white rounded-xl shadow divide-y">${D.comptes.map(c => `
<div class="p-4 flex flex-wrap gap-3 items-center">
${c.photo ? `<img src="${esc(c.photo)}" alt="" class="w-10 h-10 rounded-full" referrerpolicy="no-referrer">` : '<i class="fas fa-store text-2xl text-blue-900 w-10 text-center" aria-hidden="true"></i>'}
<div class="flex-1 min-w-[14rem]"><p class="font-semibold">${esc(c.nom)} ${c.confiance ? '<span class="text-xs bg-blue-900 text-white px-2 py-0.5 rounded-full">vérifié</span>' : ''} ${c.bloque ? '<span class="text-xs bg-red-600 text-white px-2 py-0.5 rounded-full">bloqué</span>' : ''}</p>
<p class="text-xs text-gray-500">${c.marchand ? 'Commerçant ajouté par vous' : esc(c.email)} · ${c.whatsapp ? 'WhatsApp +' + esc(c.whatsapp) + ' · ' : ''}${c.nbAnnonces} annonce(s) · inscrit le ${esc(date(c.creeLe))}</p></div>
<button type="button" data-act="confiance" data-uid="${esc(c.uid)}" data-v="${c.confiance ? 0 : 1}" class="px-3 py-1.5 rounded-lg text-sm font-semibold ${c.confiance ? 'bg-gray-100' : 'bg-blue-900 text-white'}" title="Vendeur vérifié : badge visible et annonces publiées sans validation">${c.confiance ? 'Retirer « vérifié »' : 'Marquer vérifié'}</button>
<button type="button" data-act="bloquer" data-uid="${esc(c.uid)}" data-v="${c.bloque ? 0 : 1}" class="px-3 py-1.5 rounded-lg text-sm font-semibold ${c.bloque ? 'bg-green-600 text-white' : 'text-red-600 hover:bg-red-50'}">${c.bloque ? 'Débloquer' : 'Bloquer'}</button>
${c.marchand ? `<button type="button" data-act="pour" data-uid="${esc(c.uid)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-orange-500 text-white">Ajouter une annonce</button>` : ''}
</div>`).join('') || '<p class="p-4 text-gray-500">Aucun vendeur inscrit pour le moment.</p>'}</div>`;
        } else if (vue === 'ajouter') afficherAjout();
    }

    function badge(a) { const [c, l] = LIB[statutDe(a)] || LIB.attente; return `<span class="text-xs font-semibold px-2 py-0.5 rounded-full ${c}">${l}</span>`; }
    function ligne(a) {
        return `<div class="p-3 flex gap-3 items-center flex-wrap">
<img src="${esc(a.photo || '')}" alt="" class="w-16 h-16 rounded-lg object-cover bg-gray-100">
<div class="flex-1 min-w-[14rem]"><p class="font-semibold">${badge(a)} ${esc(a.titre)}</p><p class="text-sm text-gray-600">${esc(prix(a.prix))} · ${esc(catNom(a.categorie))} · ${esc(a.ville)} · ${esc(a.vendeur)}${a.verifie ? ' ✔' : ''}</p><p class="text-xs text-gray-500">Créée le ${esc(date(a.creeLe))}${a.expireLe ? ' · expire le ' + esc(date(a.expireLe)) : ''}</p></div>
<a href="/annonces/voir/?id=${esc(a.id)}" target="_blank" rel="noopener" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100">Voir</a>
${a.statut !== 'publiee' ? `<button type="button" data-act="publier" data-id="${esc(a.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-green-600 text-white">Publier</button>` : `<button type="button" data-act="refuser" data-id="${esc(a.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100">Retirer</button>`}
<button type="button" data-act="supprimer" data-id="${esc(a.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50">Supprimer</button></div>`;
    }
    function carteModeration(a) {
        const v = vendeurDe(a.uid);
        return `<div class="bg-white rounded-xl shadow p-4 mb-4" id="mod-${esc(a.id)}">
<div class="flex flex-wrap justify-between gap-2"><div><p class="font-bold text-lg">${esc(a.titre)}</p><p class="text-orange-600 font-bold">${esc(prix(a.prix))}${a.negociable ? ' (à débattre)' : ''}</p>
<p class="text-sm text-gray-600">${esc(catNom(a.categorie))} · ${esc(a.ville)}${a.quartier ? ', ' + esc(a.quartier) : ''} · déposée le ${esc(date(a.creeLe))}</p>
<p class="text-sm text-gray-600">Vendeur : <b>${esc(a.vendeur)}</b> ${v.email ? '(' + esc(v.email) + ')' : ''} · ${v.nbAnnonces || 0} annonce(s)</p></div>
<div class="flex flex-wrap gap-2 items-start"><button type="button" data-act="publier" data-id="${esc(a.id)}" class="px-4 py-2 rounded-lg font-semibold bg-green-600 text-white"><i class="fas fa-check" aria-hidden="true"></i> Publier</button>
<button type="button" data-act="refuser" data-id="${esc(a.id)}" class="px-4 py-2 rounded-lg font-semibold bg-gray-100"><i class="fas fa-times" aria-hidden="true"></i> Refuser</button>
<button type="button" data-act="supprimer" data-id="${esc(a.id)}" class="px-4 py-2 rounded-lg font-semibold text-red-600 hover:bg-red-50"><i class="fas fa-trash" aria-hidden="true"></i></button></div></div>
<div data-detail class="mt-3 text-sm text-gray-500"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i></div></div>`;
    }
    async function detailler(id) {
        const box = $(`#mod-${id} [data-detail]`); if (!box) return;
        try {
            const { annonce: a } = await api('GET', 'voir', { params: { id } });
            box.innerHTML = `<div class="flex gap-2 overflow-x-auto pb-2">${a.photos.map(p => `<a href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt="" class="h-32 rounded-lg"></a>`).join('')}</div>
<p class="whitespace-pre-line text-gray-800 mt-2">${esc(a.description)}</p><p class="mt-2">WhatsApp : <a class="text-green-700 font-semibold" href="https://wa.me/${esc(a.whatsapp)}" target="_blank" rel="noopener">+${esc(a.whatsapp)}</a> · État : ${esc(a.etat || 'non précisé')} · Livraison : ${a.livraison ? 'oui' : 'non'}</p>`;
        } catch (e) { box.textContent = e.message; }
    }

    /* ---------- Annonce pour un commerçant + import du catalogue ---------- */
    function afficherAjout() {
        const marchands = D.comptes.filter(c => c.marchand && !c.bloque);
        const opt = marchands.map(c => `<option value="${esc(c.uid)}" ${c.uid === marchandChoisi ? 'selected' : ''}>${esc(c.nom)}${c.confiance ? ' ✔' : ''} (+${esc(c.whatsapp)})</option>`).join('');
        const I = 'mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg bg-white';
        $('#vue-contenu').innerHTML = `
<div class="bg-white rounded-xl shadow p-5">
<h2 class="font-bold text-lg">Importer le catalogue AutoTechZone</h2>
<p class="text-sm text-gray-600 mb-3">Crée une annonce « Vendeur vérifié AutoTechZone » pour chaque produit de la boutique (avec ses photos). Les produits déjà importés sont ignorés.</p>
<button type="button" id="btn-import" class="bg-blue-900 text-white px-4 py-2 rounded-lg font-semibold"><i class="fas fa-file-import" aria-hidden="true"></i> Importer mes produits</button>
<p id="import-etat" class="text-sm mt-2"></p>
</div>
<div class="bg-white rounded-xl shadow p-5">
<h2 class="font-bold text-lg">1. Choisir ou créer le commerçant</h2>
<p class="text-sm text-gray-600 mb-3">Pour les commerçants que vous connaissez et qui n'ont pas de compte Google : vous publiez à leur place, les acheteurs les contactent sur leur WhatsApp.</p>
<div class="grid md:grid-cols-2 gap-4">
<label class="block font-semibold text-sm">Commerçant existant<select id="m-choix" class="${I}"><option value="">— Choisir —</option>${opt}</select></label>
<form id="form-marchand" class="grid grid-cols-2 gap-2 items-end">
<label class="col-span-2 block font-semibold text-sm">Nouveau commerçant : nom de la boutique<input id="m-nom" required maxlength="60" class="${I}"></label>
<label class="block font-semibold text-sm">WhatsApp<input id="m-wa" required type="tel" placeholder="77 123 45 67" class="${I}"></label>
<label class="block font-semibold text-sm">Ville<select id="m-ville" class="${I}">${CFG.villes.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>
<label class="flex items-center gap-2 text-sm"><input id="m-verifie" type="checkbox" class="w-5 h-5"> Vendeur vérifié</label>
<button class="bg-orange-500 text-white rounded-lg px-3 py-2 font-semibold">Créer</button>
</form></div></div>
<form id="form-annonce" class="bg-white rounded-xl shadow p-5 space-y-3 ${marchandChoisi ? '' : 'opacity-50 pointer-events-none'}">
<h2 class="font-bold text-lg">2. L'annonce</h2>
<div><div id="a-photos" class="grid grid-cols-4 md:grid-cols-8 gap-2"></div>
<label class="mt-2 inline-flex items-center gap-2 bg-blue-50 text-blue-900 font-semibold px-3 py-2 rounded-lg cursor-pointer"><i class="fas fa-camera" aria-hidden="true"></i> Ajouter des photos<input type="file" id="a-fichiers" accept="image/*" multiple class="sr-only"></label> <span id="a-etat-photos" class="text-sm text-gray-600"></span></div>
<label class="block font-semibold text-sm">Titre<input id="a-titre" maxlength="90" class="${I}"></label>
<div class="grid sm:grid-cols-4 gap-3">
<label class="block font-semibold text-sm sm:col-span-2">Catégorie<select id="a-cat" class="${I}">${CFG.categories.map(c => `<option value="${esc(c[0])}">${esc(c[1])}</option>`).join('')}</select></label>
<label class="block font-semibold text-sm">État<select id="a-etat" class="${I}"><option value="">Non précisé</option><option value="neuf">Neuf</option><option value="occasion">Occasion</option><option value="reconditionne">Reconditionné</option></select></label>
<label class="block font-semibold text-sm">Prix (FCFA)<input id="a-prix" type="number" min="0" class="${I}"></label></div>
<label class="block font-semibold text-sm">Description<textarea id="a-desc" rows="4" maxlength="3000" class="${I}"></textarea></label>
<div class="grid sm:grid-cols-3 gap-3">
<label class="block font-semibold text-sm">Ville<select id="a-ville" class="${I}">${CFG.villes.map(v => `<option>${esc(v)}</option>`).join('')}</select></label>
<label class="block font-semibold text-sm">Quartier<input id="a-quartier" maxlength="60" class="${I}"></label>
<label class="flex items-center gap-4 text-sm pt-6"><span><input id="a-neg" type="checkbox" class="w-4 h-4"> À débattre</span><span><input id="a-livr" type="checkbox" class="w-4 h-4"> Livraison</span></label></div>
<button class="bg-green-600 text-white px-5 py-2 rounded-lg font-semibold"><i class="fas fa-paper-plane" aria-hidden="true"></i> Publier l'annonce</button>
</form>`;
        const m = vendeurDe(marchandChoisi); if (m.ville) $('#a-ville').value = m.ville;
        afficherPhotosForm();
        $('#m-choix').addEventListener('change', (e) => { marchandChoisi = e.target.value; photosForm = []; afficherAjout(); });
        $('#form-marchand').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                const d = await api('POST', 'marchand', { body: { nom: $('#m-nom').value, whatsapp: $('#m-wa').value, ville: $('#m-ville').value, confiance: $('#m-verifie').checked } });
                marchandChoisi = d.compte.uid; toast('Commerçant créé.'); await charger(); vue = 'ajouter'; afficher();
            } catch (err) { toast(err.message); }
        });
        $('#a-fichiers').addEventListener('change', async (e) => {
            const fichiers = [...e.target.files].slice(0, 8 - photosForm.length); e.target.value = '';
            for (let k = 0; k < fichiers.length; k++) {
                $('#a-etat-photos').textContent = `Envoi ${k + 1}/${fichiers.length}…`;
                try { photosForm.push(await envoyerPhoto(fichiers[k], marchandChoisi)); afficherPhotosForm(); } catch (err) { toast(err.message); }
            }
            $('#a-etat-photos').textContent = '';
        });
        $('#form-annonce').addEventListener('submit', async (e) => {
            e.preventDefault();
            const v = vendeurDe(marchandChoisi);
            const annonce = { titre: $('#a-titre').value, categorie: $('#a-cat').value, etat: $('#a-etat').value || null, prix: $('#a-prix').value === '' ? null : $('#a-prix').value, description: $('#a-desc').value, ville: $('#a-ville').value, quartier: $('#a-quartier').value, negociable: $('#a-neg').checked, livraison: $('#a-livr').checked, whatsapp: v.whatsapp, photos: photosForm.map(p => p.cle) };
            try { await api('POST', 'creer', { headers: { 'X-Uid': marchandChoisi }, body: { annonce } }); toast('Annonce publiée.'); photosForm = []; await charger(); vue = 'ajouter'; afficher(); }
            catch (err) { toast(err.message); }
        });
        $('#btn-import').addEventListener('click', importer);
    }
    function afficherPhotosForm() {
        const el = $('#a-photos'); if (!el) return;
        el.innerHTML = photosForm.map((p, n) => `<div class="relative"><img src="${esc(p.url)}" alt="" class="w-full aspect-square object-cover rounded-lg"><button type="button" data-retirer="${n}" class="absolute top-1 right-1 bg-red-600 text-white w-6 h-6 rounded-full text-xs" aria-label="Retirer">×</button></div>`).join('');
        el.onclick = (e) => { const b = e.target.closest('[data-retirer]'); if (b) { photosForm.splice(+b.dataset.retirer, 1); afficherPhotosForm(); } };
    }
    async function reduire(blob) {
        const MAX = 1600;
        let src; try { src = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
        catch { src = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ko(new Error('Image illisible')); im.src = URL.createObjectURL(blob); }); }
        const r = Math.min(1, MAX / Math.max(src.width, src.height));
        const c = document.createElement('canvas'); c.width = Math.round(src.width * r); c.height = Math.round(src.height * r);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(src, 0, 0, c.width, c.height);
        return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
    }
    async function envoyerPhoto(blob, uid) {
        const j = await reduire(blob);
        return await api('POST', 'photo', { body: j, brut: true, headers: { 'Content-Type': 'image/jpeg', 'X-Uid': uid } });
    }

    async function importer() {
        const etat = $('#import-etat'), btn = $('#btn-import');
        if (typeof PRODUITS === 'undefined' || !window.ATZ) return toast('Catalogue introuvable.');
        if (!confirm('Créer une annonce pour chaque produit de la boutique AutoTechZone ?')) return;
        btn.disabled = true;
        try {
            let atz = D.comptes.find(c => c.marchand && /^autotechzone$/i.test(c.nom));
            if (!atz) { atz = (await api('POST', 'marchand', { body: { nom: 'AutoTechZone', whatsapp: '768583333', ville: 'Dakar', confiance: true } })).compte; }
            const dejas = new Set(D.annonces.filter(a => a.uid === atz.uid && a.source).map(a => a.source));
            const produits = ATZ.appliquer(PRODUITS, await ATZ.charger()).filter(p => MAP_CAT[p.categorie] && !dejas.has(p.id));
            let photosAdmin = { photos: {}, principales: {} };
            try { photosAdmin = await (await fetch('/api/photos?all=1&frais=1', { cache: 'no-store' })).json(); } catch { /* ignoré */ }
            let ok = 0, ko = 0;
            for (let k = 0; k < produits.length; k++) {
                const p = produits[k];
                etat.textContent = `Produit ${k + 1} / ${produits.length} : ${p.nom}…`;
                try {
                    const urls = [];
                    const princ = photosAdmin.principales && photosAdmin.principales[p.id];
                    if (princ) urls.push(princ);
                    if (p.image && !/^https?:/.test(p.image)) urls.push('/' + String(p.image).replace(/^\//, '')); // pas de photos d'illustration prises sur Internet
                    (photosAdmin.photos[p.id] || []).forEach(x => urls.push(x.url));
                    const uniques = [...new Set(urls)].slice(0, 8);
                    const cles = [];
                    for (const u of uniques) {
                        try { const r = await fetch(u); if (r.ok) cles.push((await envoyerPhoto(await r.blob(), atz.uid)).cle); } catch { /* photo ignorée */ }
                    }
                    if (!cles.length) { ko++; continue; }
                    const desc = (String(p.description || '').trim() || p.nom) + '\n\nVendu par la boutique AutoTechZone, Yoff (Dakar). Livraison possible partout au Sénégal.';
                    const txt = (p.nom + ' ' + (p.description || '')).toLowerCase();
                    const annonce = { titre: p.nom.slice(0, 90), categorie: MAP_CAT[p.categorie], etat: /recondition/.test(txt) ? 'reconditionne' : (/occasion/.test(txt) ? 'occasion' : null), prix: p.prix == null ? null : p.prix, description: desc, ville: 'Dakar', quartier: 'Yoff', negociable: false, livraison: true, whatsapp: '221768583333', photos: cles };
                    await api('POST', 'creer', { headers: { 'X-Uid': atz.uid }, body: { annonce, source: p.id } });
                    ok++;
                } catch (err) { ko++; console.warn(p.id, err); }
            }
            etat.textContent = `Terminé : ${ok} annonce(s) créée(s)${ko ? ', ' + ko + ' produit(s) ignoré(s) car sans vraie photo : ajoutez-leur des photos dans l\'onglet Photos puis relancez l\'import' : ''}.`;
            await charger(); vue = 'ajouter'; afficher(); $('#import-etat').textContent = etat.textContent;
        } catch (e) { etat.textContent = e.message; }
        finally { btn.disabled = false; }
    }

    /* ---------- Actions ---------- */
    document.addEventListener('click', async (e) => {
        const b = e.target.closest('#ecran-annonces [data-act]'); if (!b) return;
        const { act, id, uid } = b.dataset;
        try {
            if (act === 'publier') await api('POST', 'moderer', { body: { id, statut: 'publiee' } });
            else if (act === 'refuser' || act === 'retirer') {
                const motif = prompt('Motif (visible par le vendeur) :', act === 'retirer' ? 'Annonce signalée et retirée' : 'Photos ou description insuffisantes');
                if (motif === null) return;
                await api('POST', 'moderer', { body: { id, statut: 'refusee', motif } });
            } else if (act === 'supprimer') { if (!confirm('Supprimer définitivement cette annonce ?')) return; await api('POST', 'moderer', { body: { id, statut: 'supprimee' } }); }
            else if (act === 'traite') await api('POST', 'signalement-traite', { body: { index: +b.dataset.i, id } });
            else if (act === 'confiance') await api('POST', 'compte', { body: { uid, confiance: b.dataset.v === '1' } });
            else if (act === 'bloquer') { if (b.dataset.v === '1' && !confirm('Bloquer ce compte ? Ses annonces seront retirées.')) return; await api('POST', 'compte', { body: { uid, bloque: b.dataset.v === '1' } }); }
            else if (act === 'pour') { marchandChoisi = uid; vue = 'ajouter'; afficher(); return; }
            else if (act === 'reindexer') { const d = await api('POST', 'reindexer'); toast(d.total + ' annonce(s) indexée(s).'); }
            toast('Fait.');
            await charger();
        } catch (err) { toast(err.message); }
    });
    document.addEventListener('click', (e) => { const b = e.target.closest('#sous-onglets .vue'); if (!b) return; vue = b.dataset.vue; if (charge) { afficher(); if (vue !== 'ajouter') charger(); } });
    document.addEventListener('click', (e) => { if (e.target.closest('#btn-rafraichir')) charger(); });
    window.addEventListener('atz-onglet-annonces', charger);
})();
