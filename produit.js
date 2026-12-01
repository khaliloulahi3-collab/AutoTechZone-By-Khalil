/* Pages détail produit / service — galerie photos, panier, partage.
   Les données de la page sont dans window.FICHE (écrit par le générateur de pages). */
(function () {
    'use strict';
    const F = window.FICHE || {};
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
    const btnAjout = $('#btn-ajouter');
    if (btnAjout) btnAjout.addEventListener('click', () => {
        const panier = store.get('atz-panier', {}) || {};
        panier[F.id] = (Number(panier[F.id]) || 0) + 1;
        store.set('atz-panier', panier);
        majCompteur();
        toast(`${esc(F.nom)} ajouté au panier · <a href="/#panier" class="underline font-semibold text-orange-300">Voir le panier</a>`);
    });
    majCompteur();

    /* ---------- Partage ---------- */
    const btnPartage = $('#btn-partager');
    if (btnPartage) btnPartage.addEventListener('click', async () => {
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
    fetch('/api/photos?id=' + encodeURIComponent(F.id)).then(r => r.ok ? r.json() : null).then(d => {
        const extra = (d && d.photos ? d.photos : []).map(p => p.url);
        if (!extra.length) return;
        // Pour un service, les photos ajoutées remplacent l'image d'illustration
        photos = F.illustration ? extra : photos.concat(extra);
        initGalerie();
        const n = $('#nb-photos'); if (n) n.textContent = photos.length > 1 ? `${photos.length} photos` : '';
    }).catch(() => {});
})();
