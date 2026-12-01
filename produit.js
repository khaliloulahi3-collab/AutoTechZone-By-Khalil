/* Pages détail produit / service — galerie photos, panier, partage.
   Les données de la page sont dans window.FICHE (écrit par le générateur de pages). */
(function () {
    'use strict';
    const F = window.FICHE || {};
    if (F.dynamique) F.id = new URLSearchParams(location.search).get('id') || '';
    const $ = (s) => document.querySelector(s);
    const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* ---------- Stockage local (panier partagé avec la page d'accueil) ---------- */
    const store = {
        get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignoré */ } },
    };
    function majCompteur() {
        const panier = store.get('atz-panier', {}) || {};
        const n = Object.values(panier).reduce((s, q) => s + (Number(q) > 0 ? Math.floor(q) : 0), 0);
        document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = n; });
    }
    function toast(msg) {
        const t = $('#toast'); if (!t) return;
        t.innerHTML = msg;
        t.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
        clearTimeout(toast._t);
        toast._t = setTimeout(() => t.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none'), 3500);
    }
    document.addEventListener('click', (ev) => {
        if (!ev.target.closest('#btn-ajouter')) return;
        const panier = store.get('atz-panier', {}) || {};
        panier[F.id] = (Number(panier[F.id]) || 0) + 1;
        store.set('atz-panier', panier);
        majCompteur();
        toast(`${esc(F.nom)} ajouté au panier · <a href="/#panier" class="underline font-semibold text-orange-300">Voir le panier</a>`);
    });
    majCompteur();

    /* ---------- Partage ---------- */
    document.addEventListener('click', async (ev) => {
        if (!ev.target.closest('#btn-partager')) return;
        const data = { title: F.nom, text: F.nom + ' – AutoTechZone By Khalil', url: location.href };
        try {
            if (navigator.share) { await navigator.share(data); return; }
            await navigator.clipboard.writeText(location.href);
            toast('Lien copié : vous pouvez le coller dans WhatsApp, Facebook…');
        } catch { /* partage annulé */ }
    });

    /* ---------- Galerie ---------- */
    let photos = (F.photos || []).slice();
    let i = 0;
    const main = $('#galerie-principale'), compteur = $('#galerie-compteur'), vignettes = $('#galerie-vignettes');
    const prec = $('#galerie-prec'), suiv = $('#galerie-suiv');

    function afficher(n) {
        if (!photos.length || !main) return;
        i = (n + photos.length) % photos.length;
        main.src = photos[i];
        main.alt = `${F.nom} – photo ${i + 1} sur ${photos.length}`;
        if (compteur) compteur.textContent = `${i + 1} / ${photos.length}`;
        const multi = photos.length > 1;
        [prec, suiv, compteur].forEach(el => el && el.classList.toggle('hidden', !multi));
        if (vignettes) {
            vignettes.classList.toggle('hidden', !multi);
            vignettes.querySelectorAll('button').forEach((b, k) => {
                b.classList.toggle('ring-4', k === i); b.classList.toggle('ring-orange-500', k === i);
                b.setAttribute('aria-current', k === i ? 'true' : 'false');
            });
            const actif = vignettes.children[i];
            if (actif && actif.scrollIntoView) actif.scrollIntoView({ block: 'nearest', inline: 'center' });
        }
        if (lb && !lb.classList.contains('hidden')) majLightbox();
    }
    function construireVignettes() {
        if (!vignettes) return;
        vignettes.innerHTML = photos.map((src, k) => `
            <button type="button" data-k="${k}" class="shrink-0 w-20 h-16 md:w-24 md:h-20 rounded-lg overflow-hidden bg-white border" aria-label="Voir la photo ${k + 1}">
                <img src="${esc(src)}" alt="" class="w-full h-full object-cover" loading="lazy">
            </button>`).join('');
    }
    if (vignettes) vignettes.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) afficher(Number(b.dataset.k)); });
    if (prec) prec.addEventListener('click', () => afficher(i - 1));
    if (suiv) suiv.addEventListener('click', () => afficher(i + 1));

    /* Balayage tactile */
    function swipe(el, gauche, droite) {
        let x0 = null;
        el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
        el.addEventListener('touchend', (e) => {
            if (x0 === null) return;
            const dx = e.changedTouches[0].clientX - x0; x0 = null;
            if (Math.abs(dx) > 40) (dx < 0 ? gauche : droite)();
        });
    }
    if (main) swipe(main, () => afficher(i + 1), () => afficher(i - 1));

    /* Plein écran */
    const lb = $('#lightbox'), lbImg = $('#lightbox-img'), lbCompteur = $('#lightbox-compteur');
    function majLightbox() { lbImg.src = photos[i]; lbImg.alt = main.alt; lbCompteur.textContent = `${i + 1} / ${photos.length}`; }
    function ouvrirLb() { if (!lb || !photos.length) return; majLightbox(); lb.classList.remove('hidden'); document.body.style.overflow = 'hidden'; $('#lightbox-fermer').focus(); }
    function fermerLb() { if (!lb) return; lb.classList.add('hidden'); document.body.style.overflow = ''; }
    if (main) main.addEventListener('click', ouvrirLb);
    if (lb) {
        $('#lightbox-fermer').addEventListener('click', fermerLb);
        $('#lightbox-prec').addEventListener('click', () => afficher(i - 1));
        $('#lightbox-suiv').addEventListener('click', () => afficher(i + 1));
        lb.addEventListener('click', (e) => { if (e.target === lb) fermerLb(); });
        swipe(lbImg, () => afficher(i + 1), () => afficher(i - 1));
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') fermerLb();
        if (e.key === 'ArrowRight') afficher(i + 1);
        if (e.key === 'ArrowLeft') afficher(i - 1);
    });

    function initGalerie() {
        const vide = $('#galerie-vide');
        if (!photos.length) { if (vide) vide.classList.remove('hidden'); if (main) main.classList.add('hidden'); [prec, suiv, compteur].forEach(el => el && el.classList.add('hidden')); return; }
        if (vide) vide.classList.add('hidden');
        if (main) main.classList.remove('hidden');
        construireVignettes(); afficher(Math.min(i, photos.length - 1));
    }
    initGalerie();

    /* Photos ajoutées depuis l'espace admin */
    if (F.id) fetch('/api/photos?id=' + encodeURIComponent(F.id)).then(r => r.ok ? r.json() : null).then(d => {
        const extra = (d && d.photos ? d.photos : []).map(p => p.url);
        const princ = d && d.principale ? String(d.principale).replace(/^\//, '') : '';
        if (!extra.length && !princ) return;
        // Pour un service, les photos ajoutées remplacent l'image d'illustration
        if (extra.length) photos = F.illustration ? extra : photos.concat(extra);
        // Photo principale choisie dans l'espace admin : en premier
        const k = princ ? photos.findIndex(u => String(u).replace(/^\//, '') === princ) : -1;
        if (k > 0) photos.unshift(photos.splice(k, 1)[0]);
        initGalerie();
        const n = $('#nb-photos'); if (n) n.textContent = photos.length > 1 ? `${photos.length} photos` : '';
    }).catch(() => {});

    /* ---------- Modifications faites depuis l'espace admin (nom, prix, description, ajout, suppression) ---------- */
    if (F.type !== 'produit' || !window.ATZ) return;
    const WA = (typeof WHATSAPP !== 'undefined') ? WHATSAPP : '221768583333';
    const CATS = (typeof CATEGORIES !== 'undefined') ? CATEGORIES : {};
    const ICO = (typeof ICONES !== 'undefined') ? ICONES : {};
    const wa = (t) => `https://wa.me/${WA}?text=${encodeURIComponent(t)}`;
    const fcfa = (n) => Number(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + ' FCFA';
    const prixTxt = (p) => (p.prix == null || p.categorie === 'surcommande') ? (p.categorie === 'surcommande' ? 'Sur devis' : 'Prix sur demande') : (p.aPartirDe ? 'À partir de ' : '') + fcfa(p.prix);
    const btnVert = 'flex-1 text-center bg-green-500 hover:bg-green-600 text-white px-5 py-3 rounded-lg font-bold';

    function infos(p, nbPhotos) {
        const veh = p.categorie === 'vehicules', sc = p.categorie === 'surcommande';
        const surDemande = p.prix == null || veh;
        const points = String(p.description || '').split(/ · |\n+/).map(x => x.trim()).filter(x => x && !/^faites défiler/i.test(x));
        let actions;
        if (veh && p.prix != null) actions = `<a href="${wa(`Bonjour, je suis intéressé(e) par le véhicule ${p.nom} à ${fcfa(p.prix)}. Est-il toujours disponible ? Peut-on organiser une visite ?`)}" target="_blank" rel="noopener" class="${btnVert}"><i class="fab fa-whatsapp" aria-hidden="true"></i> Demander une visite</a>`;
        else if (surDemande) actions = `<a href="${wa(sc ? `Bonjour, je souhaite un devis pour : ${p.nom}.\nMon besoin : ` : `Bonjour, je souhaite connaître le prix et la disponibilité de : ${p.nom}.`)}" target="_blank" rel="noopener" class="${btnVert}"><i class="fab fa-whatsapp" aria-hidden="true"></i> ${sc ? 'Demander un devis' : 'Demander le prix'}</a>`;
        else actions = `<button type="button" id="btn-ajouter" class="flex-1 bg-blue-900 hover:bg-blue-800 text-white px-5 py-3 rounded-lg font-bold"><i class="fas fa-cart-plus mr-1" aria-hidden="true"></i> Ajouter au panier</button>
            <a href="${wa(`Bonjour, je souhaite commander : ${p.nom} (${prixTxt(p)}).`)}" target="_blank" rel="noopener" class="${btnVert}"><i class="fab fa-whatsapp" aria-hidden="true"></i> Commander sur WhatsApp</a>`;
        const chip = (ic, t) => `<span class="bg-blue-50 text-blue-900 rounded-full px-3 py-1"><i class="fas ${ic} mr-1" aria-hidden="true"></i> ${t}</span>`;
        const chips = (veh ? '' : chip('fa-truck', 'Livraison à Dakar et partout au Sénégal')) + chip('fa-mobile-alt', 'Wave · Orange Money · Mixx by Yas · Espèces') + (sc ? chip('fa-file-invoice', 'Devis gratuit · délai selon disponibilité') : '');
        const badge = p.badge ? `<span class="inline-block ${p.badge === 'Promo' ? 'bg-red-500' : 'bg-orange-500'} text-white text-xs font-bold px-2 py-1 rounded mb-2">${esc(p.badge)}</span>` : '';
        return `${badge}
<p class="text-xs uppercase tracking-wide text-gray-500 mb-1">${esc(CATS[p.categorie] || '')} <span id="nb-photos" class="normal-case">${nbPhotos > 1 ? '· ' + nbPhotos + ' photos' : ''}</span></p>
<h1 class="text-2xl md:text-4xl font-bold mb-3">${esc(p.nom)}</h1>
<p class="text-2xl md:text-3xl font-bold ${p.prix == null ? 'text-orange-600' : 'text-blue-900'} mb-5">${esc(prixTxt(p))}</p>
<ul class="space-y-2 mb-6 text-gray-700">${points.map(x => `<li class="flex gap-2"><i class="fas fa-check text-green-600 mt-1" aria-hidden="true"></i><span>${esc(x)}</span></li>`).join('')}</ul>
<div class="flex flex-col sm:flex-row gap-3 mb-4">${actions}</div>
<div class="flex flex-wrap gap-2 text-xs mb-5">${chips}</div>
<div class="flex flex-wrap gap-4 text-sm">
<button type="button" id="btn-partager" class="text-blue-900 font-semibold hover:underline"><i class="fas fa-share-alt" aria-hidden="true"></i> Partager ce produit</button>
<a href="${wa(`Bonjour, j'ai une question sur : ${p.nom}.`)}" target="_blank" rel="noopener" class="text-green-700 font-semibold hover:underline"><i class="fab fa-whatsapp" aria-hidden="true"></i> Poser une question</a>
</div>`;
    }
    function afficherInfos(p) {
        const zone = $('#fiche-infos'); if (!zone) return;
        F.nom = p.nom;
        zone.innerHTML = infos(p, photos.length);
        document.title = `${p.nom} – ${prixTxt(p)} | AutoTechZone Dakar`;
        const ariane = $('#ariane-nom'); if (ariane) ariane.textContent = p.nom;
        if (main) main.alt = p.nom;
    }
    function indisponible(titre, texte) {
        const zone = $('#fiche-infos'); if (!zone) return;
        zone.innerHTML = `<h1 class="text-2xl md:text-3xl font-bold mb-3">${esc(titre)}</h1>
<p class="text-gray-700 mb-5">${esc(texte)}</p>
<div class="flex flex-col sm:flex-row gap-3"><a href="/#produits" class="flex-1 text-center bg-blue-900 hover:bg-blue-800 text-white px-5 py-3 rounded-lg font-bold">Voir le catalogue</a>
<a href="${wa('Bonjour, je recherche : ')}" target="_blank" rel="noopener" class="${btnVert}"><i class="fab fa-whatsapp" aria-hidden="true"></i> Nous écrire</a></div>`;
        document.title = titre + ' | AutoTechZone Dakar';
    }
    function mini(q) {
        const im = q.image ? `<img src="${esc(q.image)}" alt="" class="w-full h-32 object-cover" loading="lazy">`
            : `<div class="h-32 bg-gradient-to-br from-blue-900 to-blue-700 flex items-center justify-center"><i class="fas ${q.icone || ICO[q.categorie] || 'fa-box'} text-3xl text-orange-400" aria-hidden="true"></i></div>`;
        return `<a href="${ATZ.lien(q)}" class="bg-gray-50 rounded-lg shadow-sm overflow-hidden hover:shadow-md transition block">${im}<div class="p-3"><p class="font-semibold text-sm leading-tight">${esc(q.nom)}</p><p class="text-orange-600 text-sm font-bold mt-1">${esc(prixTxt(q))}</p></div></a>`;
    }

    ATZ.charger().then(m => {
        if (F.dynamique) {
            const liste = ATZ.appliquer(typeof PRODUITS !== 'undefined' ? PRODUITS : [], m);
            const p = liste.find(x => x.id === F.id);
            if (!p) { indisponible('Produit introuvable', 'Ce produit n’existe pas ou n’est plus disponible.'); $('#galerie-vide') && initGalerie(); return; }
            afficherInfos(p);
            const grille = $('#autres-grille');
            if (grille) grille.innerHTML = liste.filter(x => x.id !== p.id && x.categorie === p.categorie).concat(liste.filter(x => x.categorie !== p.categorie && x.categorie !== 'vehicules')).slice(0, 4).map(mini).join('');
            return;
        }
        const mm = m.produits[F.id];
        if (!mm) return;
        if (mm.supprime) { indisponible('Produit plus disponible', 'Ce produit n’est plus proposé. Découvrez nos autres produits ou écrivez-nous : nous pouvons le trouver pour vous.'); return; }
        if (F.produit) afficherInfos(ATZ.fusionner(F.produit, mm));
    });
})();
