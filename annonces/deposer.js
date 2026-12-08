/* Page /annonces/deposer/ : dépôt et modification d'une annonce */
(function () {
    'use strict';
    const { api, config, session, boutonGoogle, esc, toast, reduire, formatTel, $ } = window.ATZA;
    const idEdit = new URLSearchParams(location.search).get('id') || '';
    let photos = []; // { cle, url }
    let max = 8, envois = 0;
    const cleDeUrl = (u) => String(u).replace(/^\/api\/annonce-photo\//, '');

    function afficherPhotos() {
        $('#photos').innerHTML = photos.map((p, n) => `
<div class="relative aspect-square rounded-lg overflow-hidden bg-gray-100 shadow">
  <img src="${esc(p.url)}" alt="Photo ${n + 1}" class="w-full h-full object-cover">
  ${n === 0 ? '<span class="absolute top-1 left-1 bg-orange-500 text-white text-xs px-2 py-0.5 rounded">Principale</span>' : `<button type="button" data-premier="${n}" class="absolute top-1 left-1 bg-white/90 text-xs px-2 py-0.5 rounded font-semibold" title="Mettre en photo principale"><i class="fas fa-star text-orange-500" aria-hidden="true"></i></button>`}
  <button type="button" data-retirer="${n}" class="absolute top-1 right-1 bg-red-600 text-white w-7 h-7 rounded-full" aria-label="Retirer la photo ${n + 1}"><i class="fas fa-times" aria-hidden="true"></i></button>
</div>`).join('');
        $('#zone-photo').classList.toggle('hidden', photos.length >= max);
    }
    $('#photos').addEventListener('click', (e) => {
        const r = e.target.closest('[data-retirer]'), p = e.target.closest('[data-premier]');
        if (r) photos.splice(+r.dataset.retirer, 1);
        if (p) photos.unshift(photos.splice(+p.dataset.premier, 1)[0]);
        afficherPhotos();
    });
    $('#fichiers').addEventListener('change', async (e) => {
        const fichiers = [...e.target.files].slice(0, max - photos.length); e.target.value = '';
        const etat = $('#etat-photos');
        for (let k = 0; k < fichiers.length; k++) {
            envois++;
            etat.textContent = `Envoi de la photo ${k + 1} sur ${fichiers.length}…`;
            try {
                const blob = await reduire(fichiers[k]);
                const d = await api('POST', 'photo', { body: blob, brut: true, headers: { 'Content-Type': 'image/jpeg' } });
                photos.push({ cle: d.cle, url: d.url }); afficherPhotos();
            } catch (err) { toast(err.message); if (err.code === 'non_connecte') { location.reload(); return; } }
            finally { envois--; }
        }
        etat.textContent = '';
    });

    function erreur(msg) { const p = $('#erreur'); p.textContent = msg; p.classList.toggle('hidden', !msg); if (msg) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); }

    $('#form').addEventListener('submit', async (e) => {
        e.preventDefault(); erreur('');
        if (envois > 0) return erreur('Attendez la fin de l\'envoi des photos.');
        if (!photos.length) return erreur('Ajoutez au moins une photo.');
        if (!$('#f-accord').checked) return erreur('Cochez la case pour confirmer que votre annonce respecte les règles.');
        const annonce = {
            titre: $('#f-titre').value, categorie: $('#f-categorie').value, etat: $('#f-etat').value || null,
            prix: $('#f-prix').value === '' ? null : $('#f-prix').value, negociable: $('#f-negociable').checked,
            description: $('#f-description').value, ville: $('#f-ville').value, quartier: $('#f-quartier').value,
            whatsapp: $('#f-whatsapp').value, livraison: $('#f-livraison').checked, photos: photos.map(p => p.cle),
        };
        const btn = $('#btn-publier'); btn.disabled = true; btn.classList.add('opacity-60');
        try {
            const d = idEdit ? await api('PUT', 'modifier', { body: { id: idEdit, annonce } }) : await api('POST', 'creer', { body: { annonce } });
            const a = d.annonce;
            $('#form').classList.add('hidden'); $('#succes').classList.remove('hidden');
            $('#succes-titre').textContent = idEdit ? 'Annonce modifiée !' : (a.statut === 'publiee' ? 'Annonce publiée !' : 'Annonce envoyée !');
            $('#succes-texte').textContent = a.statut === 'attente' ? 'Notre équipe la vérifie. Elle sera en ligne en général dans les 24 heures.' : (a.statut === 'publiee' ? 'Elle est visible par tous dès maintenant.' : '');
            $('#succes-voir').href = '/annonces/voir/?id=' + a.id;
            window.scrollTo({ top: 0 });
        } catch (err) {
            erreur(err.message);
            if (err.code === 'non_connecte') setTimeout(() => location.reload(), 1500);
        } finally { btn.disabled = false; btn.classList.remove('opacity-60'); }
    });

    async function ouvrirFormulaire() {
        $('#bloc-connexion').classList.add('hidden');
        const c = await config();
        max = c.maxPhotos || 8;
        $('#f-categorie').insertAdjacentHTML('beforeend', c.categories.map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join(''));
        $('#f-ville').insertAdjacentHTML('beforeend', c.villes.map(v => `<option>${esc(v)}</option>`).join(''));
        const compte = session.compte() || {};
        if (compte.whatsapp) $('#f-whatsapp').value = formatTel(compte.whatsapp);
        if (compte.ville) $('#f-ville').value = compte.ville;
        if (idEdit) {
            $('#titre-page').textContent = 'Modifier mon annonce';
            $('#btn-publier span').textContent = 'Enregistrer les modifications';
            try {
                const { annonce: a, proprietaire } = await api('GET', 'voir', { params: { id: idEdit } });
                if (!proprietaire) throw new Error('Vous ne pouvez modifier que vos propres annonces.');
                $('#f-titre').value = a.titre; $('#f-categorie').value = a.categorie; $('#f-etat').value = a.etat || '';
                $('#f-prix').value = a.prix == null ? '' : a.prix; $('#f-negociable').checked = !!a.negociable;
                $('#f-description').value = a.description; $('#f-ville').value = a.ville; $('#f-quartier').value = a.quartier || '';
                $('#f-whatsapp').value = formatTel(a.whatsapp); $('#f-livraison').checked = !!a.livraison; $('#f-accord').checked = true;
                photos = a.photos.map(u => ({ url: u, cle: cleDeUrl(u) }));
            } catch (err) { toast(err.message); setTimeout(() => { location.href = '/annonces/mon-compte/'; }, 2000); return; }
        }
        afficherPhotos();
        $('#form').classList.remove('hidden');
    }

    if (session.jeton()) ouvrirFormulaire().catch(e => toast(e.message));
    else { $('#bloc-connexion').classList.remove('hidden'); boutonGoogle($('#google-btn'), () => ouvrirFormulaire()).catch(e => toast(e.message)); }
})();
