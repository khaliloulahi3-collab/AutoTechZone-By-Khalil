/* ==================================================================
   CATALOGUE AUTOTECHZONE — fichier unique utilisé par tout le site
   (page d'accueil, pages produit, pages service et espace admin).
   Après une modification ici, régénérez les pages produit (outil de Claude)
   puis publiez le site sur Netlify.
   Les photos supplémentaires s'ajoutent sans republier, depuis /admin/.
   ================================================================== */
const WHATSAPP = '221768583333';

/* Catalogue : pour ajouter un produit, copiez une ligne et changez les valeurs.
   - categorie : 'informatique' | 'telephones' | 'accessoires' | 'electromenager' | 'vehicules'
   - prix : nombre en FCFA sans espaces, ou null pour « Prix sur demande »
   - aPartirDe : true si le prix dépend de la configuration (affiche « À partir de »)
   - image : chemin de la photo (dossier images/), ou null pour une vignette « Photo à venir »
   - badge : texte facultatif ('Promo', 'Top vente'...) ou ''
   Les véhicules et les produits « sur demande » ne passent pas par le panier : le bouton ouvre WhatsApp. */
const PRODUITS = [
    // ---------- Informatique ----------
    { id: 'hp-elitebook-x360-1030-g3', categorie: 'informatique', nom: 'HP EliteBook x360 1030 G3', badge: 'Top vente',
      description: 'Core i7-8250U (jusqu\'à 3,4 GHz) · 16 Go RAM · SSD 256 Go · Écran tactile 13,3" Full HD · Rotatif 360° · Clavier rétroéclairé, empreinte digitale · État 10/10',
      prix: 225000, image: 'images/hp-elitebook-x360-1030-g3.jpg' },
    { id: 'lenovo-thinkpad-x280', categorie: 'informatique', nom: 'Lenovo ThinkPad X280', badge: '',
      description: 'Core i5 · 8 Go RAM · SSD 256 Go · 12,5" · Ultraportable léger et robuste, idéal études et bureau',
      prix: 160000, image: 'images/lenovo-thinkpad-x280.jpg' },
    { id: 'hp-elitebook-14', categorie: 'informatique', nom: 'HP EliteBook 14"', badge: '', aPartirDe: true,
      description: 'Portable professionnel aluminium · Plusieurs configurations Core i5 / i7 disponibles · Demandez la fiche détaillée',
      prix: 160000, image: 'images/hp-elitebook-14.jpg' },
    { id: 'dell-latitude-14', categorie: 'informatique', nom: 'Dell Latitude 14"', badge: '', aPartirDe: true,
      description: 'Portable professionnel Dell · Windows 11 · Plusieurs configurations disponibles · Demandez la fiche détaillée',
      prix: 155000, image: 'images/dell-latitude-14.jpg' },
    { id: 'lenovo-thinkcentre-aio', categorie: 'informatique', nom: 'Lenovo ThinkCentre tout-en-un', badge: '',
      description: 'Ordinateur de bureau tout-en-un (écran intégré) · Idéal bureau, accueil, caisse · Configuration sur demande',
      prix: null, image: 'images/lenovo-thinkcentre-aio.jpg' },
    { id: 'epson-l3150', categorie: 'informatique', nom: 'Imprimante Epson EcoTank L3150', badge: 'Promo',
      description: 'Multifonction 3-en-1 (impression, copie, numérisation) · Wi-Fi · Réservoirs d\'encre rechargeables, très faible coût par page',
      prix: 179000, image: 'images/epson-l3150.jpg' },
    { id: 'kaspersky-plus', categorie: 'informatique', nom: 'Antivirus Kaspersky', badge: 'Promo', icone: 'fa-shield-alt',
      description: 'Protection antivirus en temps réel contre virus, logiciels espions et sites frauduleux · Licence 1 an · Installation possible',
      prix: 14000, image: 'images/kaspersky-antivirus.jpg' },

    // ---------- Téléphones ----------
    { id: 'iphone-reconditionnes', categorie: 'telephones', nom: 'iPhone reconditionnés', badge: '',
      description: 'Plusieurs modèles et couleurs disponibles · Testés et garantis · Demandez les modèles et prix du jour',
      prix: null, image: 'images/iphone-reconditionnes.jpg' },
    { id: 'smartphone-huawei', categorie: 'telephones', nom: 'Smartphone Huawei', badge: '',
      description: 'Grand écran, appareil photo performant · Bon état · Modèle et prix sur demande',
      prix: null, image: 'images/smartphone-huawei.jpg' },
    { id: 'modio-m8', categorie: 'telephones', nom: 'Smartphone Modio M8 4G', badge: 'Neuf',
      description: '4 Go RAM · 64 Go de stockage · 4G LTE · Caméra arrière 8 MP · Neuf sous emballage',
      prix: null, image: 'images/smartphone-m8-4g.jpg' },
    { id: 'galaxy-s21', categorie: 'telephones', nom: 'Samsung Galaxy S21', badge: 'Promo',
      description: '128 Go · 8 Go RAM · 5G · Triple caméra · Plusieurs coloris disponibles',
      prix: 115000, image: 'images/samsung-galaxy-s21.jpg' },

    // ---------- Accessoires ----------
    { id: 'oraimo-freepods-3', categorie: 'accessoires', nom: 'Écouteurs Oraimo FreePods 3', badge: '',
      description: 'Écouteurs sans fil Bluetooth · Réduction de bruit en appel (ENC) · Basses puissantes · Boîtier de charge',
      prix: 12500, image: 'images/oraimo-freepods-3.jpg' },
    { id: 'oraimo-ecouteurs', categorie: 'accessoires', nom: 'Écouteurs sans fil Oraimo', badge: '',
      description: 'Écouteurs Bluetooth légers · Boîtier de charge · Neufs sous emballage',
      prix: 9000, image: 'images/oraimo-ecouteurs-sans-fil.jpg' },
    { id: 'logitech-m220', categorie: 'accessoires', nom: 'Souris sans fil Logitech M220 Silent', badge: '',
      description: 'Clics silencieux · Récepteur USB · Portée 10 m · Jusqu\'à 18 mois d\'autonomie',
      prix: 9500, image: 'images/logitech-m220-silent.jpg' },
    { id: 'chargeurs-batteries', categorie: 'accessoires', nom: 'Chargeurs & batteries pour portables', badge: '', aPartirDe: true,
      description: 'HP, Dell, Lenovo, Toshiba, Acer, Sony, Compaq… · Indiquez le modèle de votre ordinateur pour vérifier la compatibilité',
      prix: 9000, image: 'images/chargeurs-batteries.jpg' },
    { id: 'wd-elements', categorie: 'accessoires', nom: 'Disque dur externe WD Elements', badge: '',
      description: 'Disque dur externe portable Western Digital · USB · Idéal pour sauvegarder photos, documents et films · Capacité à préciser à la commande',
      prix: 15000, image: 'images/wd-elements.jpg' },
    { id: 'boitier-disque-25', categorie: 'accessoires', nom: 'Boîtier pour disque dur 2,5"', badge: '', icone: 'fa-hdd',
      description: 'Transformez un disque dur de portable en disque externe USB · Montage possible sur place',
      prix: 5000, image: 'images/boitier-disque-25.jpg' },
    { id: 'repeteur-tplink-ac1200', categorie: 'accessoires', nom: 'Répéteur Wi-Fi TP-Link AC1200 (RE330)', badge: 'Neuf', icone: 'fa-wifi',
      description: 'Étend la couverture Wi-Fi de votre box · Double bande 5 GHz (867 Mbps) + 2,4 GHz (300 Mbps) · Compatible OneMesh · Installation facile via l\'app Tether · Fonctionne avec toutes les box',
      prix: 25000, image: 'images/repeteur-tplink-ac1200.jpg' },
    { id: 'cable-cat6-100m', categorie: 'accessoires', nom: 'Câble réseau Cat6 UTP 100 m (extérieur)', badge: '', icone: 'fa-network-wired',
      description: 'Rouleau de câble Ethernet Cat6 UTP de 100 m, gaine extérieure · Haut débit · Connecteurs RJ45 disponibles sur demande',
      prix: 17000, image: 'images/cable-cat6-utp-100m.jpg' },
    { id: 'kit-iphone', categorie: 'accessoires', nom: 'Kit Accessoires iPhone', badge: '',
      description: 'Chargeur, écouteurs, étui',
      prix: 25000, image: 'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80' },

    // ---------- Électroménager ----------
    { id: 'refrigerateur-combine', categorie: 'electromenager', nom: 'Réfrigérateur combiné inox', badge: 'Neuf',
      description: 'Réfrigérateur + congélateur · Finition inox · Livraison à domicile · Marque, capacité et prix sur demande',
      prix: null, image: 'images/refrigerateur-combine-inox.jpg' },

    // ---------- Sur commande (devis sur WhatsApp, délai selon disponibilité) ----------
    { id: 'sc-videosurveillance', categorie: 'surcommande', nom: 'Vidéosurveillance (caméras, DVR/NVR)', badge: '', icone: 'fa-video',
      description: 'Caméras IP et dôme, enregistreurs 4 à 16 canaux, disques de surveillance, accès sur smartphone · Pose et câblage par nos techniciens',
      prix: null, image: null },
    { id: 'sc-reseau', categorie: 'surcommande', nom: 'Réseau & Wi-Fi professionnel', badge: '', icone: 'fa-network-wired',
      description: 'Routeurs, switchs 5 à 48 ports, points d\'accès Wi-Fi, câblage · Installation maison, bureau, école, hôtel',
      prix: null, image: null },
    { id: 'sc-ecrans', categorie: 'surcommande', nom: 'Écrans PC (bureautique, gaming, 4K)', badge: '', icone: 'fa-desktop',
      description: 'Écrans 19" à 27", incurvés, gaming 144 Hz et plus, 4K · Câbles HDMI/DisplayPort et supports',
      prix: null, image: null },
    { id: 'sc-ssd', categorie: 'surcommande', nom: 'SSD externes & stockage', badge: '', icone: 'fa-hard-drive',
      description: 'SSD externes 500 Go à 2 To, SSD internes, clés USB · Installation SSD et clonage de vos données',
      prix: null, image: null },
    { id: 'sc-projecteurs', categorie: 'surcommande', nom: 'Vidéoprojecteurs & écrans de projection', badge: '', icone: 'fa-film',
      description: 'Projecteurs bureau, école et home cinéma, écrans trépied ou muraux, supports plafond · Installation sur demande',
      prix: null, image: null },
    { id: 'sc-codes-barres', categorie: 'surcommande', nom: 'Lecteurs codes-barres & étiquettes', badge: '', icone: 'fa-barcode',
      description: 'Lecteurs filaires et sans fil, imprimantes d\'étiquettes et de tickets, terminaux d\'inventaire · Configuration avec votre logiciel',
      prix: null, image: null },
    { id: 'sc-sacs', categorie: 'surcommande', nom: 'Sacs & housses pour ordinateurs', badge: '', icone: 'fa-briefcase',
      description: 'Sacs à dos, sacoches, housses, sacs antivol et à roulettes · Pour écrans 13" à 17", plusieurs coloris',
      prix: null, image: null },

    // ---------- Véhicules ----------
    { id: 'rav4-2020', categorie: 'vehicules', nom: 'Toyota RAV4 2020', badge: 'Promo',
      description: 'SUV blanc · Intérieur cuir · Écran tactile · Marchepieds · 4x4, Diesel, 50 000 km · Faites défiler les 9 photos',
      prix: 12500000, image: 'images/toyota-rav4-2020-1.jpg',
      galerie: [1,2,3,4,5,6,7,8,9].map(n => `images/toyota-rav4-2020-${n}.jpg`) },
    { id: 'swm-g03f-2024', categorie: 'vehicules', nom: 'SWM G03F 2024 – 7 places', badge: 'Nouveau',
      description: 'SUV familial orange métallisé · 7 places · Essence 1.5 L (1 498 cm³, 51 kW / 69 ch) · Boîte manuelle · 6 100 km · 1re immatriculation : 27/12/2024 · Toit ouvrant · Intérieur cuir · Écran Android · Radars de recul · Déjà dédouané · Faites défiler les 10 photos',
      prix: 12000000, image: 'images/swm-g03f-2024-1.jpg',
      galerie: [1,2,3,4,5,6,7,8,9,10].map(n => `images/swm-g03f-2024-${n}.jpg`) },
];

const CATEGORIES = {
    informatique:   'Informatique',
    telephones:     'Téléphones',
    accessoires:    'Accessoires',
    electromenager: 'Électroménager',
    surcommande:    'Sur commande',
    vehicules:      'Véhicules',
};

const ICONES = { informatique: 'fa-laptop', telephones: 'fa-mobile-alt', accessoires: 'fa-headphones', electromenager: 'fa-blender', surcommande: 'fa-truck', vehicules: 'fa-car' };

/* Services : une page détail est créée pour chacun (/services/<id>/).
   - image : photo d'illustration (remplacée automatiquement par vos propres photos ajoutées dans l'espace admin) */
const SERVICES = [
    { id: 'vtc', nom: 'Service VTC', icone: 'fa-car', couleur: 'blue',
      resume: 'Transport professionnel dans tout Dakar et les régions du Sénégal.',
      points: ['Transferts aéroport AIBD', 'Courses en ville et longues distances', 'Chauffeurs expérimentés'],
      texte: 'Besoin d’un chauffeur pour un transfert vers l’aéroport AIBD, une course en ville ou un déplacement en région ? Indiquez-nous la date, l’heure, le lieu de départ et la destination sur WhatsApp : nous vous confirmons la disponibilité et le tarif avant la course.',
      bouton: 'Réserver un VTC',
      message: 'Bonjour, je souhaite réserver un VTC.\nDate et heure : \nDépart : \nArrivée : ',
      image: 'https://images.unsplash.com/photo-1512941937669-90a1b58eaf55?auto=format&fit=crop&w=1200&q=80', imageIllustration: true },
    { id: 'apres-vente', nom: 'Service Après-Vente', icone: 'fa-tools', couleur: 'orange',
      resume: 'Réparation et maintenance de vos appareils électroniques.',
      points: ['Diagnostic de téléphones et ordinateurs', 'Remplacement d\'écrans et batteries', 'Garantie sur les produits vendus'],
      texte: 'Téléphone ou ordinateur en panne, écran cassé, batterie fatiguée ? Décrivez-nous l’appareil et le problème sur WhatsApp : nous établissons un diagnostic et vous annonçons le prix de la réparation avant toute intervention.',
      bouton: 'Demander une réparation',
      message: 'Bonjour, j\'ai besoin du service après-vente.\nAppareil : \nProblème : ',
      image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80', imageIllustration: true },
    { id: 'location-vehicules', nom: 'Location de Véhicules', icone: 'fa-key', couleur: 'green',
      resume: 'Location à court et long terme de véhicules de qualité.',
      points: ['Avec ou sans chauffeur', 'À la journée, à la semaine ou au mois', 'Véhicules entretenus'],
      texte: 'Pour un déplacement professionnel, un événement ou des vacances, louez un véhicule avec ou sans chauffeur, à la journée, à la semaine ou au mois. Indiquez vos dates et vos besoins sur WhatsApp : nous vous proposons un véhicule disponible et un devis.',
      bouton: 'Demander un devis',
      message: 'Bonjour, je souhaite louer un véhicule.\nDates : \nAvec ou sans chauffeur : ',
      image: 'https://images.unsplash.com/photo-1606768666853-403c90a9ad06?auto=format&fit=crop&w=1200&q=80', imageIllustration: true },
];
