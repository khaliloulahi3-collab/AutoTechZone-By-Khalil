/* Page /annonces/voir/?id= : détail d'une annonce */
(function () {
    'use strict';
    const { api, config, carte, prix, depuis, ETATS, esc, toast, lienWhatsapp, formatTel, $ } = window.ATZA;
    const id = new URLSearchParams(location.search).get('id') || '';
    let photos = [], i = 0;

    function montrer(k) {
        if (!photos.length) return;
        i = (k + photos.length) % photos.length;
        $('#photo').src = photos[i];
        $('#compteur').textContent = `${i + 1} / ${photos.length}`;
        document.querySelectorAll('#vignettes button').forEach((b, n) => b.classList.toggle('ring-2', n === i));
    }

    async function charger() {
        let d;
        try { d = await api('GET', 'voir', { params: { id } }); }
        catch { $('#chargement').classList.add('hidden'); $('#introuvable').classList.remove('hidden'); return; }
        const a = d.annonce, c = await config().catch(() => ({ categories: [] }));
        const nomCat = (c.categories.find(x => x[0] === a.categorie) || [])[1] || 'Annonces';
        document.title = `${a.titre} – ${a.prix != null ? prix(a.prix) : 'Annonce'} – ${a.ville} | AutoTechZone`;
        const md = document.querySelector('meta[name="description"]'); if (md) md.content = `${a.titre} à ${a.ville}. ${a.description.slice(0, 140)}`;
        $('#ariane-cat').textContent = nomCat; $('#ariane-cat').href = '/annonces/?cat=' + encodeURIComponent(a.categorie);
        $('#titre').textContent = a.titre;
        $('#prix').innerHTML = esc(prix(a.prix)) + (a.negociable && a.prix != null ? ' <span class="text-sm font-normal text-gray-500">à débattre</span>' : '');
        $('#lieu').innerHTML = `<i class="fas fa-map-marker-alt" aria-hidden="true"></i> ${esc(a.ville)}${a.quartier ? ', ' + esc(a.quartier) : ''} · publiée ${esc(depuis(a.publieLe || a.creeLe))}`;
        $('#description').textContent = a.description;
        const det = [['Catégorie', nomCat], ['État', ETATS[a.etat] || 'Non précisé'], ['Livraison', a.livraison ? 'Possible' : 'À convenir'], ['Référence', a.id.slice(-8).toUpperCase()]];
        $('#details').innerHTML = det.map(([k, v]) => `<div class="bg-gray-50 rounded-lg p-3"><dt class="text-gray-500">${esc(k)}</dt><dd class="font-semibold">${esc(v)}</dd></div>`).join('');
        $('#vendeur').innerHTML = esc(a.vendeur || 'Vendeur') + (a.verifie ? ' <span class="text-sm font-normal text-blue-900"><i class="fas fa-check-circle text-orange-500" aria-hidden="true"></i> vérifié</span>' : '');
        $('#autres-vendeur').href = '/annonces/?vendeur=' + encodeURIComponent(a.vendeurId);

        const vendu = a.statut === 'vendue';
        $('#vendu').classList.toggle('hidden', !vendu);
        const btn = $('#btn-whatsapp');
        if (vendu || !a.whatsapp) { btn.classList.add('opacity-50', 'pointer-events-none'); btn.lastChild.textContent = vendu ? ' Article vendu' : ' Contact indisponible'; }
        else {
            btn.href = lienWhatsapp(a.whatsapp, `Bonjour, je suis intéressé(e) par votre annonce « ${a.titre} » (${prix(a.prix)}) vue sur AutoTechZone : ${location.origin}/annonces/voir/?id=${a.id}`);
            btn.title = 'WhatsApp ' + formatTel(a.whatsapp);
        }

        photos = a.photos || [];
        $('#photo').alt = a.titre;
        $('#vignettes').innerHTML = photos.length > 1 ? photos.map((p, n) => `<button type="button" class="flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden bg-white shadow ring-orange-500" aria-label="Photo ${n + 1}"><img src="${esc(p)}" alt="" class="w-full h-full object-cover" loading="lazy"></button>`).join('') : '';
        ['#prec', '#suiv', '#compteur'].forEach(s => $(s).classList.toggle('hidden', photos.length < 2));
        montrer(0);

        if (d.proprietaire) {
            const b = $('#bandeau-proprio');
            const etats = { attente: ['bg-yellow-50 border border-yellow-200', 'Votre annonce est en attente de validation. Elle sera visible par tous après vérification.'], refusee: ['bg-red-50 border border-red-200', 'Votre annonce a été refusée' + (a.motifRefus ? ' : ' + a.motifRefus : '.') + ' Modifiez-la pour la soumettre à nouveau.'], publiee: ['bg-green-50 border border-green-200', 'Votre annonce est en ligne jusqu\'au ' + new Date(a.expireLe).toLocaleDateString('fr-FR') + '.'], vendue: ['bg-gray-50 border', 'Cette annonce est marquée comme vendue.'] };
            const [cls, txt] = etats[a.statut] || etats.publiee;
            b.className = 'mb-4 rounded-xl p-4 text-sm flex flex-wrap items-center gap-3 justify-between ' + cls;
            b.innerHTML = `<span>${esc(txt)}</span><a href="/annonces/deposer/?id=${esc(a.id)}" class="bg-blue-900 text-white px-3 py-1.5 rounded-lg font-semibold"><i class="fas fa-pen" aria-hidden="true"></i> Modifier</a>`;
        }
        $('#chargement').classList.add('hidden');
        $('#annonce').classList.remove('hidden');

        api('GET', 'liste', { params: { cat: a.categorie } }).then(r => {
            const sim = r.annonces.filter(x => x.id !== a.id).slice(0, 4);
            if (sim.length) { $('#similaires').innerHTML = sim.map(carte).join(''); $('#similaires-bloc').classList.remove('hidden'); }
        }).catch(() => {});
    }

    $('#prec').addEventListener('click', () => montrer(i - 1));
    $('#suiv').addEventListener('click', () => montrer(i + 1));
    $('#vignettes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) montrer([...b.parentNode.children].indexOf(b)); });
    $('#photo').addEventListener('click', () => { if (!photos.length) return; $('#lightbox-img').src = photos[i]; $('#lightbox').classList.remove('hidden'); });
    $('#lightbox').addEventListener('click', (e) => { if (e.target.id !== 'lightbox-img') $('#lightbox').classList.add('hidden'); });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { $('#lightbox').classList.add('hidden'); $('#fenetre-signaler').classList.add('hidden'); }
        if (e.key === 'ArrowLeft') montrer(i - 1); if (e.key === 'ArrowRight') montrer(i + 1);
    });
    $('#btn-partager').addEventListener('click', async () => {
        const url = location.href, titre = $('#titre').textContent;
        if (navigator.share) { try { await navigator.share({ title: titre, url }); } catch { /* annulé */ } return; }
        try { await navigator.clipboard.writeText(url); toast('Lien copié.'); } catch { toast(url); }
    });
    $('#btn-signaler').addEventListener('click', () => $('#fenetre-signaler').classList.remove('hidden'));
    $('#annuler-signaler').addEventListener('click', () => $('#fenetre-signaler').classList.add('hidden'));
    $('#form-signaler').addEventListener('submit', async (e) => {
        e.preventDefault();
        const motif = $('#motif').value + ($('#motif-detail').value.trim() ? ' : ' + $('#motif-detail').value.trim() : '');
        try { await api('POST', 'signaler', { body: { id, motif } }); $('#fenetre-signaler').classList.add('hidden'); toast('Merci, notre équipe va vérifier cette annonce.'); }
        catch (err) { toast(err.message); }
    });

    charger();
})();
