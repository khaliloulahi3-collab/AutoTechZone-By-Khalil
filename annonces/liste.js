/* Page /annonces/ : recherche et liste des annonces */
(function () {
    'use strict';
    const { api, config, carte, esc, $ } = window.ATZA;
    const form = $('#filtres');
    const CHAMPS = ['q', 'cat', 'ville', 'min', 'max', 'tri', 'vendeur', 'page'];
    let cats = [];

    function params() {
        const u = new URLSearchParams(location.search), p = {};
        CHAMPS.forEach(k => { const v = u.get(k); if (v) p[k] = v; });
        return p;
    }
    function remplirForm(p) {
        ['q', 'cat', 'ville', 'min', 'max', 'tri'].forEach(k => { if (form.elements[k]) form.elements[k].value = p[k] || (k === 'tri' ? 'recent' : ''); });
        if (p.min || p.max || (p.tri && p.tri !== 'recent')) form.querySelector('details').open = true;
    }
    function aller(p, remplacer) {
        Object.keys(p).forEach(k => { if (!p[k] || (k === 'tri' && p[k] === 'recent') || (k === 'page' && p[k] == 1)) delete p[k]; });
        const qs = new URLSearchParams(p).toString();
        history[remplacer ? 'replaceState' : 'pushState'](null, '', location.pathname + (qs ? '?' + qs : ''));
        charger();
    }
    function chips(actif) {
        const b = (v, t) => `<button type="button" data-cat="${esc(v)}" class="whitespace-nowrap px-3 py-1.5 rounded-full border ${actif === v ? 'bg-blue-900 text-white border-blue-900' : 'bg-white border-gray-300 hover:border-blue-900'}">${esc(t)}</button>`;
        $('#cats').innerHTML = b('', 'Tout') + cats.map(c => b(c[0], c[1])).join('');
    }

    async function charger() {
        const p = params();
        remplirForm(p); chips(p.cat || '');
        const grille = $('#grille');
        grille.innerHTML = Array.from({ length: 8 }, () => '<div class="bg-white rounded-xl shadow h-64 animate-pulse"></div>').join('');
        $('#vide').classList.add('hidden');
        $('#lien-vendeur-reset').classList.toggle('hidden', !p.vendeur);
        try {
            const d = await api('GET', 'liste', { params: p });
            grille.innerHTML = d.annonces.map(carte).join('');
            $('#vide').classList.toggle('hidden', d.total > 0);
            const nomCat = (cats.find(c => c[0] === p.cat) || [])[1];
            $('#resume').textContent = d.total === 0 ? '' : `${d.total} annonce${d.total > 1 ? 's' : ''}${nomCat ? ' · ' + nomCat : ''}${p.ville ? ' · ' + p.ville : ''}${p.vendeur && d.annonces[0] ? ' · ' + d.annonces[0].vendeur : ''}`;
            const pag = $('#pagination'); pag.innerHTML = '';
            if (d.pages > 1) {
                const pg = d.page, btn = (n, t, dis) => `<button type="button" data-page="${n}" ${dis ? 'disabled' : ''} class="px-3 py-2 rounded-lg ${n === pg ? 'bg-blue-900 text-white' : 'bg-white shadow hover:bg-blue-50'} disabled:opacity-40">${t}</button>`;
                let h = btn(pg - 1, '<i class="fas fa-chevron-left" aria-label="Page précédente"></i>', pg <= 1);
                for (let n = Math.max(1, pg - 2); n <= Math.min(d.pages, pg + 2); n++) h += btn(n, n);
                h += btn(pg + 1, '<i class="fas fa-chevron-right" aria-label="Page suivante"></i>', pg >= d.pages);
                pag.innerHTML = h;
            }
            if (p.q || p.cat) document.title = `${p.q ? p.q + ' – ' : ''}${nomCat || 'Annonces'} au Sénégal | AutoTechZone`;
        } catch (e) {
            grille.innerHTML = `<p class="col-span-full text-red-600">${esc(e.message)}</p>`;
        }
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const p = params(); delete p.page;
        ['q', 'cat', 'ville', 'min', 'max', 'tri'].forEach(k => { p[k] = form.elements[k].value.trim(); });
        aller(p);
    });
    form.elements.cat.addEventListener('change', () => form.requestSubmit());
    form.elements.ville.addEventListener('change', () => form.requestSubmit());
    form.elements.tri.addEventListener('change', () => form.requestSubmit());
    $('#cats').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; const p = params(); delete p.page; p.cat = b.dataset.cat; aller(p); });
    $('#pagination').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (!b || b.disabled) return; const p = params(); p.page = b.dataset.page; aller(p); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    window.addEventListener('popstate', charger);

    config().then(c => {
        cats = c.categories;
        form.elements.cat.insertAdjacentHTML('beforeend', cats.map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join(''));
        form.elements.ville.insertAdjacentHTML('beforeend', c.villes.map(v => `<option>${esc(v)}</option>`).join(''));
        charger();
    }).catch(() => charger());
})();
