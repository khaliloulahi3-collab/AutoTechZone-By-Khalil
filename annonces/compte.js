/* Page /annonces/mon-compte/ : profil et gestion des annonces */
(function () {
    'use strict';
    const { api, session, boutonGoogle, prix, esc, toast, formatTel, majEntete, $ } = window.ATZA;

    const STATUTS = {
        attente: ['bg-yellow-100 text-yellow-800', 'En attente de validation'],
        publiee: ['bg-green-100 text-green-800', 'En ligne'],
        expiree: ['bg-gray-200 text-gray-700', 'Expirée'],
        refusee: ['bg-red-100 text-red-700', 'Refusée'],
        vendue: ['bg-blue-100 text-blue-900', 'Vendue'],
    };
    const statutDe = (a) => a.statut === 'publiee' && a.expireLe && Date.parse(a.expireLe) < Date.now() ? 'expiree' : a.statut;

    function ligne(a) {
        const st = statutDe(a), [cls, lib] = STATUTS[st] || STATUTS.attente;
        const jours = a.expireLe ? Math.ceil((Date.parse(a.expireLe) - Date.now()) / 864e5) : null;
        const info = st === 'publiee' ? `Expire le ${new Date(a.expireLe).toLocaleDateString('fr-FR')}` : st === 'refusee' ? 'Modifiez-la pour la renvoyer en vérification' : '';
        const b = (act, ic, t, c) => `<button type="button" data-act="${act}" data-id="${esc(a.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold ${c || 'bg-gray-100 hover:bg-gray-200'}"><i class="fas fa-${ic}" aria-hidden="true"></i> ${t}</button>`;
        const actions = [
            `<a href="/annonces/voir/?id=${esc(a.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100 hover:bg-gray-200"><i class="fas fa-eye" aria-hidden="true"></i> Voir</a>`,
            st !== 'vendue' ? `<a href="/annonces/deposer/?id=${esc(a.id)}" class="px-3 py-1.5 rounded-lg text-sm font-semibold bg-gray-100 hover:bg-gray-200"><i class="fas fa-pen" aria-hidden="true"></i> Modifier</a>` : '',
            (st === 'expiree' || st === 'vendue' || (st === 'publiee' && jours !== null && jours <= 7)) ? b('renouveler', 'redo', st === 'vendue' ? 'Remettre en vente' : 'Renouveler 30 jours', 'bg-orange-500 hover:bg-orange-600 text-white') : '',
            st === 'publiee' ? b('vendue', 'check', 'Marquer vendue') : '',
            b('supprimer', 'trash', 'Supprimer', 'text-red-600 hover:bg-red-50'),
        ].join('');
        return `<div class="bg-white rounded-xl shadow p-3 flex gap-3">
  <a href="/annonces/voir/?id=${esc(a.id)}" class="flex-shrink-0 w-24 h-24 sm:w-28 sm:h-28 rounded-lg overflow-hidden bg-gray-100">${a.photo ? `<img src="${esc(a.photo)}" alt="" class="w-full h-full object-cover">` : ''}</a>
  <div class="flex-1 min-w-0">
    <div class="flex flex-wrap items-center gap-2"><span class="text-xs font-semibold px-2 py-0.5 rounded-full ${cls}">${lib}</span><span class="text-xs text-gray-500">${esc(info)}</span></div>
    <p class="font-semibold mt-1 truncate">${esc(a.titre)}</p>
    <p class="text-orange-600 font-bold text-sm">${esc(prix(a.prix))}</p>
    <div class="flex flex-wrap gap-2 mt-2">${actions}</div>
  </div>
</div>`;
    }

    async function charger() {
        let d;
        try { d = await api('GET', 'moi'); }
        catch (e) { if (e.code === 'non_connecte') return afficherConnexion(); toast(e.message); return; }
        session.enregistrer(null, d.compte); majEntete();
        const c = d.compte;
        $('#bloc-connexion').classList.add('hidden'); $('#espace').classList.remove('hidden');
        $('#c-nom').textContent = c.nom;
        if (c.photo) { $('#c-photo').src = c.photo; $('#c-photo').classList.remove('hidden'); }
        $('#c-badge').classList.toggle('hidden', !c.confiance);
        $('#p-nom').value = c.nom; $('#p-whatsapp').value = c.whatsapp ? formatTel(c.whatsapp) : '';
        const ordre = { attente: 0, refusee: 1, publiee: 2, expiree: 3, vendue: 4 };
        const liste = d.annonces.slice().sort((x, y) => (ordre[statutDe(x)] - ordre[statutDe(y)]) || String(y.creeLe).localeCompare(String(x.creeLe)));
        $('#mes-annonces').innerHTML = liste.map(ligne).join('');
        $('#aucune').classList.toggle('hidden', liste.length > 0);
    }
    function afficherConnexion() {
        $('#espace').classList.add('hidden'); $('#bloc-connexion').classList.remove('hidden');
        boutonGoogle($('#google-btn'), () => charger()).catch(e => toast(e.message));
    }

    $('#mes-annonces').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act, id = b.dataset.id;
        if (act === 'supprimer' && !confirm('Supprimer définitivement cette annonce et ses photos ?')) return;
        const statut = { supprimer: 'supprimee', vendue: 'vendue', renouveler: 'renouveler' }[act];
        b.disabled = true;
        try { await api('POST', 'statut', { body: { id, statut } }); toast({ supprimee: 'Annonce supprimée.', vendue: 'Bravo pour la vente !', renouveler: 'Annonce en ligne pour 30 jours.' }[statut]); charger(); }
        catch (err) { toast(err.message); b.disabled = false; }
    });
    $('#btn-profil').addEventListener('click', () => $('#form-profil').classList.toggle('hidden'));
    $('#form-profil').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { const d = await api('PUT', 'profil', { body: { nom: $('#p-nom').value, whatsapp: $('#p-whatsapp').value } }); session.enregistrer(null, d.compte); toast('Profil enregistré.'); $('#form-profil').classList.add('hidden'); charger(); }
        catch (err) { toast(err.message); }
    });
    $('#btn-quitter').addEventListener('click', () => { session.quitter(); majEntete(); afficherConnexion(); });

    if (session.jeton()) charger(); else afficherConnexion();
})();
