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
        trop_de_photos: 'Ce produit a déjà 40 photos ajoutées : supprimez-en avant d\'en ajouter.',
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
    function afficherAdmin() {
        $('#ecran-connexion').classList.add('hidden');
        $('#ecran-admin').classList.remove('hidden');
        $('#deconnexion').classList.remove('hidden');
        remplirListe(); charger();
    }
    $('#form-connexion').addEventListener('submit', async (e) => {
        e.preventDefault();
        $('#erreur-connexion').classList.add('hidden');
        mdp = $('#mdp').value;
        if (await verifier()) { try { sessionStorage.setItem(CLE, mdp); } catch { /* ignoré */ } afficherAdmin(); }
    });
    $('#deconnexion').addEventListener('click', () => { try { sessionStorage.removeItem(CLE); } catch { /* ignoré */ } location.reload(); });

    /* ---------- Liste des produits ---------- */
    const ENTREES = [];
    function remplirListe() {
        const sel = $('#choix-produit');
        if (sel.options.length) return;
        const groupes = {};
        PRODUITS.forEach(p => {
            const fixes = p.galerie ? p.galerie : (p.image ? [p.image] : []);
            (groupes[CATEGORIES[p.categorie] || 'Autres'] = groupes[CATEGORIES[p.categorie] || 'Autres'] || []).push({ id: p.id, nom: p.nom, page: '/produits/' + p.id + '/', fixes });
        });
        groupes['Services'] = SERVICES.map(s => ({ id: 'service-' + s.id, nom: s.nom, page: '/services/' + s.id + '/', fixes: [], illustration: s.image }));
        Object.entries(groupes).forEach(([g, items]) => {
            const og = document.createElement('optgroup'); og.label = g;
            items.forEach(it => { ENTREES.push(it); const o = document.createElement('option'); o.value = it.id; o.textContent = it.nom; og.appendChild(o); });
            sel.appendChild(og);
        });
        const dernier = (() => { try { return sessionStorage.getItem('atz-admin-produit'); } catch { return null; } })();
        if (dernier && ENTREES.some(x => x.id === dernier)) sel.value = dernier;
        sel.addEventListener('change', () => { try { sessionStorage.setItem('atz-admin-produit', sel.value); } catch { /* ignoré */ } charger(); });
    }
    const courant = () => ENTREES.find(x => x.id === $('#choix-produit').value);

    /* ---------- Photos ---------- */
    async function charger() {
        const it = courant(); if (!it) return;
        $('#lien-fiche').href = it.page;
        const liste = $('#liste-photos');
        liste.innerHTML = '<p class="col-span-full text-gray-500">Chargement…</p>';
        let ajoutees = [];
        try { ajoutees = (await api('GET', { id: it.id, frais: Date.now() })).photos || []; }
        catch (e) { liste.innerHTML = `<p class="col-span-full text-red-600">${esc(msgErreur(e.message))}</p>`; return; }
        const fixes = it.fixes.map(src => `
            <figure class="rounded-lg overflow-hidden border bg-gray-50">
              <img src="${esc(src.startsWith('http') ? src : '/' + src.replace(/^\//, ''))}" alt="" class="w-full h-32 object-cover" loading="lazy">
              <figcaption class="text-xs text-gray-500 p-2"><i class="fas fa-lock" aria-hidden="true"></i> Photo du site</figcaption>
            </figure>`).join('');
        const illus = it.illustration && !ajoutees.length ? `
            <figure class="rounded-lg overflow-hidden border bg-gray-50">
              <img src="${esc(it.illustration)}" alt="" class="w-full h-32 object-cover opacity-70" loading="lazy">
              <figcaption class="text-xs text-gray-500 p-2">Image d'illustration (remplacée dès que vous ajoutez vos photos)</figcaption>
            </figure>` : '';
        const ajouts = ajoutees.map((p, k) => `
            <figure class="rounded-lg overflow-hidden border-2 border-orange-300 bg-white">
              <a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="Photo ajoutée ${k + 1}" class="w-full h-32 object-cover" loading="lazy"></a>
              <figcaption class="flex justify-between items-center p-2 text-xs">
                <span class="text-orange-700 font-semibold">Ajoutée</span>
                <button type="button" data-suppr="${esc(p.key)}" class="text-red-600 hover:underline"><i class="fas fa-trash" aria-hidden="true"></i> Supprimer</button>
              </figcaption>
            </figure>`).join('');
        liste.innerHTML = fixes + illus + ajouts;
        $('#aucune-photo').classList.toggle('hidden', !!(fixes || illus || ajouts));
    }

    $('#liste-photos').addEventListener('click', async (e) => {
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

    /* Reconnexion automatique pendant la session */
    if (mdp) verifier().then(ok => { if (ok) afficherAdmin(); else { mdp = ''; } });
})();
