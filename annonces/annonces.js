/* Petites annonces AutoTechZone : fonctions communes (session Google, appels à l'API, affichage). */
(function () {
    'use strict';
    const API = '/api/annonces';
    const CLE_JETON = 'atz-session';
    const CLE_COMPTE = 'atz-compte';
    const $ = (s, r) => (r || document).querySelector(s);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const MESSAGES = {
        non_connecte: 'Votre session a expiré. Reconnectez-vous avec Google.',
        connexion_refusee: 'La connexion Google a échoué. Réessayez.',
        connexion_google_non_configuree: 'La connexion Google n\'est pas encore activée sur le site.',
        session_non_configuree: 'La connexion n\'est pas encore activée sur le site.',
        google_indisponible: 'Google ne répond pas pour le moment. Réessayez dans un instant.',
        compte_bloque: 'Ce compte a été suspendu. Contactez AutoTechZone sur WhatsApp au 76 858 33 33.',
        titre_trop_court: 'Le titre doit faire au moins 5 caractères.',
        description_trop_courte: 'La description doit faire au moins 15 caractères.',
        categorie_manquante: 'Choisissez une catégorie.',
        ville_manquante: 'Choisissez une ville.',
        whatsapp_invalide: 'Numéro WhatsApp invalide. Exemple : 77 123 45 67.',
        photo_manquante: 'Ajoutez au moins une photo.',
        prix_invalide: 'Prix invalide.',
        trop_d_annonces: 'Vous avez atteint le nombre maximum d\'annonces actives (30). Supprimez ou marquez comme vendues les anciennes.',
        trop_d_annonces_aujourdhui: 'Vous avez publié beaucoup d\'annonces aujourd\'hui. Réessayez demain.',
        format_non_accepte: 'Format de photo non accepté (JPEG, PNG ou WebP).',
        fichier_trop_lourd: 'Photo trop lourde.',
        introuvable: 'Cette annonce n\'existe pas ou n\'est plus en ligne.',
        non_autorise: 'Action non autorisée.',
        action_impossible: 'Action impossible pour cette annonce.',
        motif_manquant: 'Indiquez le motif.',
        trop_de_signalements: 'Trop de signalements envoyés. Réessayez demain.',
        nom_invalide: 'Nom invalide.',
        erreur_serveur: 'Erreur du serveur. Réessayez dans un instant.',
    };
    const message = (code) => MESSAGES[code] || 'Une erreur est survenue (' + code + ').';

    const session = {
        jeton() { try { return localStorage.getItem(CLE_JETON) || ''; } catch { return ''; } },
        compte() { try { return JSON.parse(localStorage.getItem(CLE_COMPTE) || 'null'); } catch { return null; } },
        enregistrer(jeton, compte) {
            try { if (jeton) localStorage.setItem(CLE_JETON, jeton); if (compte) localStorage.setItem(CLE_COMPTE, JSON.stringify(compte)); } catch { /* ignoré */ }
        },
        quitter() { try { localStorage.removeItem(CLE_JETON); localStorage.removeItem(CLE_COMPTE); } catch { /* ignoré */ } try { window.google && google.accounts.id.disableAutoSelect(); } catch { /* ignoré */ } },
    };

    async function api(method, action, { params, body, headers, brut } = {}) {
        const h = Object.assign({}, headers || {});
        const j = session.jeton(); if (j) h.Authorization = 'Bearer ' + j;
        let corps = body;
        if (body && !brut) { corps = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
        const qs = new URLSearchParams(Object.assign({ action }, params || {})).toString();
        let r;
        try { r = await fetch(API + '?' + qs, { method, headers: h, body: corps, cache: 'no-store' }); }
        catch { throw new Error('Connexion impossible. Vérifiez votre accès à Internet.'); }
        let d = {}; try { d = await r.json(); } catch { /* ignoré */ }
        if (!r.ok) {
            if (r.status === 401 && d.erreur === 'non_connecte') session.quitter();
            const e = new Error(message(d.erreur || ('http_' + r.status))); e.code = d.erreur; e.status = r.status; throw e;
        }
        return d;
    }

    let configPromesse = null;
    const config = () => (configPromesse = configPromesse || api('GET', 'config'));

    /* Bouton « Se connecter avec Google » */
    function chargerGoogle() {
        if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
        return new Promise((ok, ko) => {
            const s = document.createElement('script');
            s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => ko(new Error('Le service Google n\'a pas pu être chargé.'));
            document.head.appendChild(s);
        });
    }
    async function boutonGoogle(conteneur, apresConnexion) {
        const c = await config();
        if (!c.googleClientId) { conteneur.innerHTML = '<p class="text-sm text-gray-600 bg-yellow-50 border border-yellow-200 rounded-lg p-3">La connexion avec Google sera disponible très bientôt. En attendant, envoyez votre annonce sur WhatsApp au <a class="text-green-700 font-semibold underline" href="https://wa.me/221768583333">76 858 33 33</a>.</p>'; return; }
        await chargerGoogle();
        google.accounts.id.initialize({
            client_id: c.googleClientId,
            ux_mode: 'popup',
            callback: async (rep) => {
                try {
                    const d = await api('POST', 'connexion', { body: { credential: rep.credential } });
                    session.enregistrer(d.jeton, d.compte);
                    majEntete();
                    apresConnexion && apresConnexion(d.compte);
                } catch (e) { toast(e.message); }
            },
        });
        conteneur.innerHTML = '';
        google.accounts.id.renderButton(conteneur, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'fr', width: Math.min(320, conteneur.clientWidth || 320) });
    }

    /* Affichage */
    const prix = (p, neg) => p == null ? 'Prix à discuter' : new Intl.NumberFormat('fr-FR').format(p).replace(/ | /g, ' ') + ' FCFA' + (neg ? '' : '');
    function depuis(iso) {
        if (!iso) return '';
        const s = (Date.now() - Date.parse(iso)) / 1000;
        if (s < 60) return 'à l\'instant';
        if (s < 3600) return 'il y a ' + Math.floor(s / 60) + ' min';
        if (s < 86400) return 'il y a ' + Math.floor(s / 3600) + ' h';
        const j = Math.floor(s / 86400);
        if (j === 1) return 'hier';
        if (j < 30) return 'il y a ' + j + ' jours';
        return 'le ' + new Date(iso).toLocaleDateString('fr-FR');
    }
    const ETATS = { neuf: 'Neuf', occasion: 'Occasion', reconditionne: 'Reconditionné' };

    function carte(a) {
        const img = a.photo ? `<img src="${esc(a.photo)}" alt="${esc(a.titre)}" loading="lazy" class="w-full h-full object-cover">`
            : '<div class="w-full h-full flex items-center justify-center text-gray-300"><i class="fas fa-image text-4xl" aria-hidden="true"></i></div>';
        return `<a href="/annonces/voir/?id=${esc(a.id)}" class="group bg-white rounded-xl shadow hover:shadow-lg transition overflow-hidden flex flex-col">
  <div class="relative aspect-[4/3] bg-gray-100">${img}
    ${a.nbPhotos > 1 ? `<span class="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-0.5 rounded"><i class="fas fa-camera" aria-hidden="true"></i> ${a.nbPhotos}</span>` : ''}
    ${a.verifie ? '<span class="absolute top-2 left-2 bg-blue-900 text-white text-xs px-2 py-0.5 rounded-full"><i class="fas fa-check-circle text-orange-400" aria-hidden="true"></i> Vendeur vérifié</span>' : ''}
  </div>
  <div class="p-3 flex flex-col gap-1 flex-1">
    <p class="font-bold text-orange-600">${esc(prix(a.prix))}${a.negociable && a.prix != null ? ' <span class="text-xs font-normal text-gray-500">à débattre</span>' : ''}</p>
    <h3 class="font-semibold text-gray-900 leading-snug line-clamp-2 group-hover:text-blue-900">${esc(a.titre)}</h3>
    <p class="text-xs text-gray-500 mt-auto pt-1"><i class="fas fa-map-marker-alt" aria-hidden="true"></i> ${esc(a.ville)}${a.quartier ? ', ' + esc(a.quartier) : ''} · ${esc(depuis(a.publieLe || a.creeLe))}</p>
  </div>
</a>`;
    }

    function toast(msg, duree) {
        let t = $('#toast');
        if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
        t.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 bg-gray-900 text-white px-5 py-3 rounded-lg shadow-lg z-50 max-w-[90vw] text-center transition-opacity';
        t.textContent = msg; t.style.opacity = '1';
        clearTimeout(toast._t); toast._t = setTimeout(() => { t.style.opacity = '0'; }, duree || 4000);
    }

    /* Lien « Mon compte » / « Se connecter » dans l'en-tête */
    function majEntete() {
        const el = $('#lien-compte'); if (!el) return;
        const c = session.jeton() && session.compte();
        el.innerHTML = c
            ? (c.photo ? `<img src="${esc(c.photo)}" alt="" class="w-7 h-7 rounded-full" referrerpolicy="no-referrer">` : '<i class="fas fa-user-circle text-xl" aria-hidden="true"></i>') + `<span class="hidden sm:inline">${esc((c.nom || '').split(' ')[0] || 'Mon compte')}</span>`
            : '<i class="fas fa-user-circle text-xl" aria-hidden="true"></i><span class="hidden sm:inline">Se connecter</span>';
    }

    /* Réduit une photo (1600 px max, JPEG) avant l'envoi */
    async function reduire(fichier) {
        const MAX = 1600;
        let source;
        try { source = await createImageBitmap(fichier, { imageOrientation: 'from-image' }); }
        catch { source = await new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ko(new Error('Image illisible')); im.src = URL.createObjectURL(fichier); }); }
        const r = Math.min(1, MAX / Math.max(source.width, source.height));
        const c = document.createElement('canvas'); c.width = Math.round(source.width * r); c.height = Math.round(source.height * r);
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(source, 0, 0, c.width, c.height);
        return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
    }

    const lienWhatsapp = (num, texte) => 'https://wa.me/' + String(num || '').replace(/\D/g, '') + (texte ? '?text=' + encodeURIComponent(texte) : '');
    const formatTel = (num) => { const d = String(num || '').replace(/\D/g, ''); return d.startsWith('221') && d.length === 12 ? d.slice(3).replace(/(\d{2})(\d{3})(\d{2})(\d{2})/, '$1 $2 $3 $4') : '+' + d; };

    window.ATZA = { api, config, session, boutonGoogle, carte, prix, depuis, ETATS, esc, toast, majEntete, reduire, lienWhatsapp, formatTel, message, $ };
    document.addEventListener('DOMContentLoaded', majEntete);
})();
