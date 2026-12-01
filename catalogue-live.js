/* Applique au catalogue les modifications faites depuis l'espace admin (/admin/) :
   produits ajoutés, modifiés (nom, description, prix, catégorie, badge) ou supprimés.
   Elles sont lues sur /api/catalogue à chaque visite : aucune republication n'est nécessaire. */
(function () {
    'use strict';
    const CHAMPS = ['nom', 'description', 'prix', 'aPartirDe', 'categorie', 'badge'];
    const VIDE = { produits: {} };

    function charger() {
        return fetch('/api/catalogue', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : VIDE))
            .then(d => (d && d.produits ? d : VIDE))
            .catch(() => VIDE);
    }

    function fusionner(p, m) {
        const q = Object.assign({}, p);
        if (m) CHAMPS.forEach(k => { if (k in m) q[k] = m[k]; });
        if (q.badge === '') delete q.badge;
        return q;
    }

    /* base : liste d'origine (catalogue.js) ; renvoie une NOUVELLE liste */
    function appliquer(base, modifs) {
        const M = (modifs && modifs.produits) || {};
        const existants = base
            .filter(p => !(M[p.id] && M[p.id].supprime))
            .map(p => fusionner(p, M[p.id]));
        const ids = new Set(base.map(p => p.id));
        const nouveaux = Object.entries(M)
            .filter(([id, m]) => m && m.nouveau && !m.supprime && !ids.has(id))
            .map(([id, m]) => fusionner({ id, nouveau: true, cree: m.cree || '', description: '', prix: null }, m))
            .sort((a, b) => String(b.cree).localeCompare(String(a.cree)));
        return nouveaux.concat(existants);
    }

    const lien = (p) => (p.nouveau ? '/produits/voir/?id=' + encodeURIComponent(p.id) : '/produits/' + p.id + '/');

    window.ATZ = { charger, appliquer, fusionner, lien, CHAMPS };
})();
