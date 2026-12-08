// Petites annonces AutoTechZone : comptes Google, dépôt, recherche, modération.
// Stockage : Netlify Blobs (magasin "annonces"), photos dans "annonces-photos".
//
// Public
//   GET  /api/annonces?action=config                 -> { googleClientId, categories, villes }
//   GET  /api/annonces?action=liste&q=&cat=&ville=&min=&max=&tri=&page=
//   GET  /api/annonces?action=voir&id=
//   POST /api/annonces?action=signaler   { id, motif }
// Compte (en-tête Authorization: Bearer <jeton de session>)
//   POST /api/annonces?action=connexion  { credential }   (jeton Google « Se connecter avec Google »)
//   GET  /api/annonces?action=moi
//   PUT  /api/annonces?action=profil     { whatsapp, nom }
//   POST /api/annonces?action=photo      corps = image JPEG/PNG/WebP
//   POST /api/annonces?action=creer      { annonce }
//   PUT  /api/annonces?action=modifier   { id, annonce }
//   POST /api/annonces?action=statut     { id, statut: vendue|publiee|supprimee|renouveler }
// Admin (Authorization: Bearer <ADMIN_PASSWORD>)
//   GET  ?action=admin                  -> toutes les annonces, comptes, signalements
//   POST ?action=moderer   { id, statut: publiee|refusee|supprimee, motif }
//   POST ?action=compte    { uid, bloque?, confiance? }
//   POST ?action=marchand  { nom, whatsapp, ville }    -> crée un vendeur sans compte Google
//   POST ?action=signalement-traite { index }
//   POST ?action=reindexer
//   (creer / modifier / photo / statut fonctionnent aussi en admin, avec le champ uid ou l'en-tête X-Uid)
import { getStore } from "@netlify/blobs";
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify as verifierSig } from "node:crypto";

const DUREE_ANNONCE_JOURS = 30;
const DUREE_SESSION_JOURS = 30;
const MAX_PHOTOS = 8;
const MAX_ACTIVES = 30;          // annonces en ligne ou en attente par compte
const MAX_PAR_JOUR = 10;         // nouvelles annonces par compte et par jour
const MAX_OCTETS_PHOTO = 4.5 * 1024 * 1024;
const PAGE = 24;

const CATEGORIES = [
  ["informatique", "Informatique"],
  ["telephones", "Téléphones & tablettes"],
  ["electronique", "TV, audio & accessoires"],
  ["electromenager", "Électroménager"],
  ["vehicules", "Voitures"],
  ["motos", "Motos & scooters"],
  ["pieces-auto", "Pièces & accessoires auto"],
  ["maison", "Maison & meubles"],
  ["mode", "Mode & beauté"],
  ["enfants", "Bébé & enfants"],
  ["sport", "Sport & loisirs"],
  ["pro", "Matériel professionnel"],
  ["autres", "Autres"],
];
const VILLES = ["Dakar", "Pikine", "Guédiawaye", "Rufisque", "Keur Massar", "Diamniadio", "Thiès", "Mbour", "Saly", "Saint-Louis", "Kaolack", "Touba", "Diourbel", "Louga", "Ziguinchor", "Fatick", "Kaffrine", "Kolda", "Sédhiou", "Tambacounda", "Kédougou", "Matam", "Autre"];
const ETATS = ["neuf", "occasion", "reconditionne"];
const CAT_IDS = new Set(CATEGORIES.map((c) => c[0]));
const PHOTO_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra } });
const erreur = (code, status = 400) => json({ erreur: code }, status);

function env(nom) {
  try { const v = globalThis.Netlify?.env?.get(nom); if (v) return v; } catch { /* ignoré */ }
  return process.env[nom] || "";
}

/* ---------------- Authentification ---------------- */
const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64u = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

function estAdmin(req) {
  const attendu = env("ADMIN_PASSWORD");
  if (!attendu) return false;
  const recu = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!recu) return false;
  const a = createHash("sha256").update(recu).digest();
  const b = createHash("sha256").update(attendu).digest();
  return timingSafeEqual(a, b);
}
function cleSession() {
  const base = env("SESSION_SECRET") || env("ADMIN_PASSWORD");
  if (!base) return null;
  return createHash("sha256").update("atz-session|" + base).digest();
}
function signerSession(uid) {
  const cle = cleSession(); if (!cle) return null;
  const corps = b64u(JSON.stringify({ uid, exp: Date.now() + DUREE_SESSION_JOURS * 864e5 }));
  return corps + "." + b64u(createHmac("sha256", cle).update(corps).digest());
}
function lireSession(req) {
  const jeton = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const cle = cleSession();
  if (!jeton || !cle || !jeton.includes(".")) return null;
  const [corps, sig] = jeton.split(".");
  const attendu = createHmac("sha256", cle).update(corps).digest();
  const recu = deB64u(sig);
  if (recu.length !== attendu.length || !timingSafeEqual(recu, attendu)) return null;
  try {
    const d = JSON.parse(deB64u(corps).toString("utf8"));
    if (!d.uid || !(d.exp > Date.now())) return null;
    return d.uid;
  } catch { return null; }
}

let cacheJwks = { cles: null, jusqua: 0 };
async function clesGoogle() {
  if (cacheJwks.cles && cacheJwks.jusqua > Date.now()) return cacheJwks.cles;
  const r = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!r.ok) throw new Error("jwks_indisponible");
  const d = await r.json();
  const age = Number((r.headers.get("cache-control") || "").match(/max-age=(\d+)/)?.[1] || 3600);
  cacheJwks = { cles: d.keys || [], jusqua: Date.now() + Math.min(age, 86400) * 1000 };
  return cacheJwks.cles;
}
async function verifierJetonGoogle(credential, clientId) {
  const parts = String(credential || "").split(".");
  if (parts.length !== 3) throw new Error("jeton_invalide");
  const entete = JSON.parse(deB64u(parts[0]).toString("utf8"));
  const charge = JSON.parse(deB64u(parts[1]).toString("utf8"));
  if (entete.alg !== "RS256") throw new Error("jeton_invalide");
  const jwk = (await clesGoogle()).find((k) => k.kid === entete.kid);
  if (!jwk) throw new Error("jeton_invalide");
  const ok = verifierSig("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]), createPublicKey({ key: jwk, format: "jwk" }), deB64u(parts[2]));
  if (!ok) throw new Error("jeton_invalide");
  if (charge.aud !== clientId) throw new Error("jeton_invalide");
  if (!["accounts.google.com", "https://accounts.google.com"].includes(charge.iss)) throw new Error("jeton_invalide");
  if (!(charge.exp * 1000 > Date.now() - 60000)) throw new Error("jeton_expire");
  if (!charge.sub || charge.email_verified === false) throw new Error("email_non_verifie");
  return charge;
}

/* ---------------- Nettoyage des données ---------------- */
const texte = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max) : "");
const uidValide = (u) => /^(g\d{5,30}|m[a-z0-9]{6,20})$/.test(u || "");
const idValide = (id) => /^[a-z0-9]{8,24}$/.test(id || "");
const clePhotoValide = (k) => /^(g\d{5,30}|m[a-z0-9]{6,20})\/[a-z0-9]{6,30}\.(jpg|png|webp)$/.test(k || "");

// Numéro WhatsApp sénégalais (ou international) -> chiffres avec indicatif
function normaliserWhatsapp(v) {
  let d = String(v || "").replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("00")) d = d.slice(2);
  if (/^7\d{8}$/.test(d) || /^3\d{8}$/.test(d)) d = "221" + d;
  return /^\d{9,15}$/.test(d) ? d : "";
}

function nettoyerAnnonce(a, uid) {
  if (!a || typeof a !== "object") return { erreur: "annonce_invalide" };
  const out = {
    titre: texte(a.titre, 90),
    description: texte(String(a.description || "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n"), 3000),
    categorie: CAT_IDS.has(a.categorie) ? a.categorie : "",
    etat: ETATS.includes(a.etat) ? a.etat : null,
    ville: VILLES.includes(a.ville) ? a.ville : "",
    quartier: texte(a.quartier, 60),
    negociable: a.negociable === true,
    livraison: a.livraison === true,
    whatsapp: normaliserWhatsapp(a.whatsapp),
    photos: Array.isArray(a.photos) ? a.photos.filter((k) => clePhotoValide(k) && k.startsWith(uid + "/")).slice(0, MAX_PHOTOS) : [],
  };
  if (a.prix === null || a.prix === "" || a.prix === undefined) out.prix = null;
  else { const n = Math.round(Number(a.prix)); if (!Number.isFinite(n) || n < 0 || n > 1e11) return { erreur: "prix_invalide" }; out.prix = n; }
  if (out.titre.length < 5) return { erreur: "titre_trop_court" };
  if (out.description.length < 15) return { erreur: "description_trop_courte" };
  if (!out.categorie) return { erreur: "categorie_manquante" };
  if (!out.ville) return { erreur: "ville_manquante" };
  if (!out.whatsapp) return { erreur: "whatsapp_invalide" };
  if (!out.photos.length) return { erreur: "photo_manquante" };
  return { annonce: out };
}

/* ---------------- Stockage ---------------- */
const magasin = () => getStore({ name: "annonces", consistency: "strong" });
const magasinPhotos = () => getStore({ name: "annonces-photos", consistency: "strong" });
const cleAnnonce = (id) => `a/${id}.json`;
const cleCompte = (uid) => `u/${uid}.json`;
const nouvelId = () => Date.now().toString(36) + randomBytes(5).toString("hex");
const urlPhoto = (k) => "/api/annonce-photo/" + k;

async function lireJSON(s, cle, defaut = null) {
  try { const d = await s.get(cle, { type: "json" }); return d ?? defaut; } catch { return defaut; }
}
async function lireIndex(s) { const d = await lireJSON(s, "index.json"); return Array.isArray(d) ? d : []; }

function resume(a) {
  return {
    id: a.id, uid: a.uid, titre: a.titre, prix: a.prix, negociable: a.negociable, categorie: a.categorie, etat: a.etat,
    ville: a.ville, quartier: a.quartier, photo: a.photos[0] ? urlPhoto(a.photos[0]) : null, nbPhotos: a.photos.length,
    statut: a.statut, creeLe: a.creeLe, publieLe: a.publieLe || null, expireLe: a.expireLe || null,
    vendeur: a.vendeurNom || "", verifie: !!a.verifie, livraison: !!a.livraison,
    ...(a.source ? { source: a.source } : {}),
  };
}
// Met à jour l'entrée de l'annonce dans l'index (relu juste avant l'écriture)
async function majIndex(s, a) {
  const idx = await lireIndex(s);
  const i = idx.findIndex((x) => x.id === a.id);
  if (a.statut === "supprimee") { if (i >= 0) idx.splice(i, 1); }
  else if (i >= 0) idx[i] = resume(a); else idx.unshift(resume(a));
  await s.setJSON("index.json", idx);
}
async function reindexer(s) {
  const { blobs } = await s.list({ prefix: "a/" });
  const idx = [];
  for (const b of blobs) {
    const a = await lireJSON(s, b.key);
    if (a && a.id && a.statut !== "supprimee") idx.push(resume(a));
  }
  idx.sort((x, y) => String(y.creeLe).localeCompare(String(x.creeLe)));
  await s.setJSON("index.json", idx);
  return idx.length;
}

const enLigne = (r, now = Date.now()) => r.statut === "publiee" && (!r.expireLe || Date.parse(r.expireLe) > now);
const sansAccents = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Identifiant public du vendeur (ne révèle pas l'identifiant Google)
const idVendeur = (uid) => createHash("sha256").update("vendeur|" + uid).digest("hex").slice(0, 14);

function versPublic(a, complet) {
  const { uid, ...r } = resume(a);
  const p = { ...r, vendeurId: idVendeur(uid), photos: a.photos.map(urlPhoto), description: a.description, majLe: a.majLe };
  if (complet) { p.whatsapp = a.whatsapp; p.motifRefus = a.motifRefus || ""; }
  else p.whatsapp = a.statut === "publiee" ? a.whatsapp : "";
  return p;
}

/* ---------------- Actions ---------------- */
export default async (req) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "";
  const s = magasin();
  const admin = estAdmin(req);
  const uidSession = admin ? null : lireSession(req);
  const corps = async () => { try { return await req.json(); } catch { return null; } };

  try {
    /* ----- Public ----- */
    if (action === "config" && req.method === "GET") {
      return json({ googleClientId: env("GOOGLE_CLIENT_ID"), categories: CATEGORIES, villes: VILLES, dureeJours: DUREE_ANNONCE_JOURS, maxPhotos: MAX_PHOTOS }, 200, { "cache-control": "public, max-age=300" });
    }

    if (action === "liste" && req.method === "GET") {
      const q = sansAccents(url.searchParams.get("q") || "").trim();
      const cat = url.searchParams.get("cat") || "";
      const ville = url.searchParams.get("ville") || "";
      const min = Number(url.searchParams.get("min")) || 0;
      const max = Number(url.searchParams.get("max")) || 0;
      const vendeur = url.searchParams.get("vendeur") || "";
      const tri = url.searchParams.get("tri") || "recent";
      const page = Math.max(1, Math.min(500, parseInt(url.searchParams.get("page") || "1", 10) || 1));
      const mots = q.split(/\s+/).filter(Boolean);
      let r = (await lireIndex(s)).filter((x) => enLigne(x));
      if (cat) r = r.filter((x) => x.categorie === cat);
      if (ville) r = r.filter((x) => x.ville === ville);
      if (vendeur) r = r.filter((x) => idVendeur(x.uid) === vendeur);
      if (min) r = r.filter((x) => x.prix != null && x.prix >= min);
      if (max) r = r.filter((x) => x.prix != null && x.prix <= max);
      if (mots.length) r = r.filter((x) => { const t = sansAccents(x.titre + " " + x.ville + " " + (x.quartier || "")); return mots.every((m) => t.includes(m)); });
      if (tri === "prix_asc") r.sort((a, b) => (a.prix ?? Infinity) - (b.prix ?? Infinity));
      else if (tri === "prix_desc") r.sort((a, b) => (b.prix ?? -1) - (a.prix ?? -1));
      else r.sort((a, b) => String(b.publieLe || b.creeLe).localeCompare(String(a.publieLe || a.creeLe)));
      const total = r.length;
      const annonces = r.slice((page - 1) * PAGE, page * PAGE).map(({ uid, statut, source, ...reste }) => ({ ...reste, vendeurId: idVendeur(uid) }));
      return json({ annonces, total, page, pages: Math.max(1, Math.ceil(total / PAGE)) }, 200, { "cache-control": "public, max-age=30" });
    }

    if (action === "voir" && req.method === "GET") {
      const id = url.searchParams.get("id");
      if (!idValide(id)) return erreur("id_invalide");
      const a = await lireJSON(s, cleAnnonce(id));
      if (!a || a.statut === "supprimee") return erreur("introuvable", 404);
      const proprio = admin || (uidSession && uidSession === a.uid);
      if (!proprio && !enLigne(a)) {
        if (a.statut === "vendue") return json({ annonce: { ...versPublic(a, false), whatsapp: "" } });
        return erreur("introuvable", 404);
      }
      return json({ annonce: versPublic(a, proprio), proprietaire: !!proprio });
    }

    if (action === "signaler" && req.method === "POST") {
      const c = await corps();
      if (!c || !idValide(c.id)) return erreur("id_invalide");
      const motif = texte(c.motif, 300);
      if (motif.length < 3) return erreur("motif_manquant");
      const a = await lireJSON(s, cleAnnonce(c.id));
      if (!a) return erreur("introuvable", 404);
      const liste = (await lireJSON(s, "signalements.json", [])) || [];
      const ip = createHash("sha256").update((req.headers.get("x-nf-client-connection-ip") || "") + "|atz").digest("hex").slice(0, 12);
      if (liste.filter((x) => x.ip === ip && Date.parse(x.date) > Date.now() - 864e5).length >= 10) return erreur("trop_de_signalements", 429);
      liste.unshift({ id: c.id, titre: a.titre, motif, date: new Date().toISOString(), ip });
      await s.setJSON("signalements.json", liste.slice(0, 500));
      return json({ ok: true });
    }

    /* ----- Connexion Google ----- */
    if (action === "connexion" && req.method === "POST") {
      const clientId = env("GOOGLE_CLIENT_ID");
      if (!clientId) return erreur("connexion_google_non_configuree", 503);
      if (!cleSession()) return erreur("session_non_configuree", 503);
      const c = await corps();
      let g;
      try { g = await verifierJetonGoogle(c && c.credential, clientId); }
      catch (e) { return erreur(e.message === "jwks_indisponible" ? "google_indisponible" : "connexion_refusee", 401); }
      const uid = "g" + g.sub;
      const maintenant = new Date().toISOString();
      const compte = (await lireJSON(s, cleCompte(uid))) || { uid, creeLe: maintenant, whatsapp: "", confiance: false, bloque: false };
      if (compte.bloque) return erreur("compte_bloque", 403);
      compte.email = texte(g.email, 120);
      compte.nomGoogle = texte(g.name || g.given_name || "", 80);
      if (!compte.nom) compte.nom = compte.nomGoogle || compte.email.split("@")[0];
      compte.photo = /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(g.picture || "") ? g.picture : "";
      compte.vuLe = maintenant;
      await s.setJSON(cleCompte(uid), compte);
      return json({ jeton: signerSession(uid), compte: compteVisible(compte) });
    }

    /* ----- Actions qui demandent un compte (ou l'admin) ----- */
    let uid = uidSession;
    if (admin) {
      const u = req.headers.get("x-uid") || url.searchParams.get("uid") || "";
      uid = uidValide(u) ? u : null;
    }
    const compteDe = async (u) => (u ? await lireJSON(s, cleCompte(u)) : null);

    if (action === "moi" && req.method === "GET") {
      if (!uidSession) return erreur("non_connecte", 401);
      const compte = await compteDe(uidSession);
      if (!compte) return erreur("non_connecte", 401);
      const mes = (await lireIndex(s)).filter((x) => x.uid === uidSession);
      return json({ compte: compteVisible(compte), annonces: mes });
    }

    if (action === "profil" && req.method === "PUT") {
      if (!uidSession) return erreur("non_connecte", 401);
      const compte = await compteDe(uidSession);
      if (!compte) return erreur("non_connecte", 401);
      const c = (await corps()) || {};
      if ("whatsapp" in c) { const w = normaliserWhatsapp(c.whatsapp); if (c.whatsapp && !w) return erreur("whatsapp_invalide"); compte.whatsapp = w; }
      if ("nom" in c) { const n = texte(c.nom, 60); if (n.length < 2) return erreur("nom_invalide"); compte.nom = n; }
      await s.setJSON(cleCompte(uidSession), compte);
      return json({ compte: compteVisible(compte) });
    }

    if (action === "photo" && req.method === "POST") {
      if (!uid) return erreur("non_connecte", 401);
      const compte = await compteDe(uid);
      if (!compte || compte.bloque) return erreur("compte_bloque", 403);
      const type = (req.headers.get("content-type") || "").split(";")[0].trim();
      if (!PHOTO_TYPES[type]) return erreur("format_non_accepte", 415);
      const data = await req.arrayBuffer();
      if (!data.byteLength) return erreur("fichier_vide");
      if (data.byteLength > MAX_OCTETS_PHOTO) return erreur("fichier_trop_lourd", 413);
      const cle = `${uid}/${Date.now().toString(36)}${randomBytes(4).toString("hex")}.${PHOTO_TYPES[type]}`;
      await magasinPhotos().set(cle, data, { metadata: { contentType: type, ajoute: new Date().toISOString() } });
      return json({ cle, url: urlPhoto(cle) }, 201);
    }

    if (action === "creer" && req.method === "POST") {
      if (!uid) return erreur("non_connecte", 401);
      const compte = await compteDe(uid);
      if (!compte) return erreur("non_connecte", 401);
      if (compte.bloque) return erreur("compte_bloque", 403);
      const c = await corps();
      const n = nettoyerAnnonce(c && c.annonce, uid);
      if (n.erreur) return erreur(n.erreur);
      const idx = await lireIndex(s);
      const miennes = idx.filter((x) => x.uid === uid);
      if (!admin) {
        if (miennes.filter((x) => x.statut === "attente" || enLigne(x)).length >= MAX_ACTIVES) return erreur("trop_d_annonces", 409);
        if (miennes.filter((x) => Date.parse(x.creeLe) > Date.now() - 864e5).length >= MAX_PAR_JOUR) return erreur("trop_d_annonces_aujourdhui", 429);
      }
      const maintenant = new Date();
      const direct = admin || compte.confiance === true;
      const a = {
        ...n.annonce, id: nouvelId(), uid, vendeurNom: compte.nom, verifie: !!compte.confiance,
        statut: direct ? "publiee" : "attente", creeLe: maintenant.toISOString(), majLe: maintenant.toISOString(),
        publieLe: direct ? maintenant.toISOString() : null,
        expireLe: direct ? new Date(maintenant.getTime() + DUREE_ANNONCE_JOURS * 864e5).toISOString() : null,
      };
      if (admin && c.source && /^[a-z0-9-]{2,80}$/.test(c.source)) a.source = c.source;
      await s.setJSON(cleAnnonce(a.id), a);
      await majIndex(s, a);
      if (!compte.whatsapp) { compte.whatsapp = a.whatsapp; await s.setJSON(cleCompte(uid), compte); }
      return json({ annonce: versPublic(a, true) }, 201);
    }

    if (action === "modifier" && req.method === "PUT") {
      const c = await corps();
      if (!c || !idValide(c.id)) return erreur("id_invalide");
      const a = await lireJSON(s, cleAnnonce(c.id));
      if (!a || a.statut === "supprimee") return erreur("introuvable", 404);
      if (!admin && a.uid !== uidSession) return erreur("non_autorise", 403);
      const compte = await compteDe(a.uid);
      if (!admin && (!compte || compte.bloque)) return erreur("compte_bloque", 403);
      const n = nettoyerAnnonce(c.annonce, a.uid);
      if (n.erreur) return erreur(n.erreur);
      Object.assign(a, n.annonce, { majLe: new Date().toISOString() });
      // Une annonce refusée ou en attente modifiée repasse en modération (sauf compte de confiance)
      if (!admin && a.statut === "refusee") { a.statut = compte && compte.confiance ? "publiee" : "attente"; a.motifRefus = ""; }
      if (a.statut === "publiee" && !a.publieLe) { a.publieLe = a.majLe; a.expireLe = new Date(Date.now() + DUREE_ANNONCE_JOURS * 864e5).toISOString(); }
      await s.setJSON(cleAnnonce(a.id), a);
      await majIndex(s, a);
      return json({ annonce: versPublic(a, true) });
    }

    if (action === "statut" && req.method === "POST") {
      const c = await corps();
      if (!c || !idValide(c.id)) return erreur("id_invalide");
      const a = await lireJSON(s, cleAnnonce(c.id));
      if (!a || a.statut === "supprimee") return erreur("introuvable", 404);
      if (!admin && a.uid !== uidSession) return erreur("non_autorise", 403);
      const maintenant = new Date();
      if (c.statut === "vendue") { if (a.statut !== "publiee") return erreur("action_impossible"); a.statut = "vendue"; }
      else if (c.statut === "supprimee") a.statut = "supprimee";
      else if (c.statut === "renouveler" || c.statut === "publiee") {
        if (!["publiee", "vendue"].includes(a.statut)) return erreur("action_impossible");
        a.statut = "publiee"; a.publieLe = maintenant.toISOString();
        a.expireLe = new Date(maintenant.getTime() + DUREE_ANNONCE_JOURS * 864e5).toISOString();
      } else return erreur("statut_invalide");
      a.majLe = maintenant.toISOString();
      await s.setJSON(cleAnnonce(a.id), a);
      await majIndex(s, a);
      if (a.statut === "supprimee") {
        const p = magasinPhotos();
        await Promise.all(a.photos.map((k) => p.delete(k).catch(() => {})));
      }
      return json({ ok: true, statut: a.statut, expireLe: a.expireLe });
    }

    /* ----- Admin ----- */
    if (!admin) return erreur(env("ADMIN_PASSWORD") ? "non_autorise" : "mot_de_passe_non_configure", 401);

    if (action === "admin" && req.method === "GET") {
      const idx = await lireIndex(s);
      const { blobs } = await s.list({ prefix: "u/" });
      const comptes = [];
      for (const b of blobs) { const u = await lireJSON(s, b.key); if (u) comptes.push({ ...compteVisible(u), email: u.email || "", bloque: !!u.bloque, creeLe: u.creeLe, vuLe: u.vuLe || null, marchand: u.uid.startsWith("m"), nbAnnonces: idx.filter((x) => x.uid === u.uid).length }); }
      comptes.sort((a, b) => String(b.creeLe).localeCompare(String(a.creeLe)));
      return json({ annonces: idx, comptes, signalements: (await lireJSON(s, "signalements.json", [])) || [], googleClientId: env("GOOGLE_CLIENT_ID") ? "configure" : "" });
    }

    if (action === "moderer" && req.method === "POST") {
      const c = await corps();
      if (!c || !idValide(c.id)) return erreur("id_invalide");
      const a = await lireJSON(s, cleAnnonce(c.id));
      if (!a) return erreur("introuvable", 404);
      const maintenant = new Date();
      if (c.statut === "publiee") {
        a.statut = "publiee"; a.motifRefus = ""; a.publieLe = maintenant.toISOString();
        a.expireLe = new Date(maintenant.getTime() + DUREE_ANNONCE_JOURS * 864e5).toISOString();
      } else if (c.statut === "refusee") { a.statut = "refusee"; a.motifRefus = texte(c.motif, 300); }
      else if (c.statut === "supprimee") a.statut = "supprimee";
      else return erreur("statut_invalide");
      a.majLe = maintenant.toISOString();
      await s.setJSON(cleAnnonce(a.id), a);
      await majIndex(s, a);
      return json({ ok: true, annonce: resume(a) });
    }

    if (action === "compte" && req.method === "POST") {
      const c = await corps();
      if (!c || !uidValide(c.uid)) return erreur("uid_invalide");
      const u = await compteDe(c.uid);
      if (!u) return erreur("introuvable", 404);
      if ("bloque" in c) u.bloque = c.bloque === true;
      if ("confiance" in c) u.confiance = c.confiance === true;
      await s.setJSON(cleCompte(u.uid), u);
      // Badge « vendeur vérifié » et retrait des annonces d'un compte bloqué
      const idx = await lireIndex(s);
      for (const r of idx.filter((x) => x.uid === u.uid)) {
        const a = await lireJSON(s, cleAnnonce(r.id)); if (!a) continue;
        a.verifie = !!u.confiance; a.vendeurNom = u.nom;
        if (u.bloque && (a.statut === "publiee" || a.statut === "attente")) { a.statut = "refusee"; a.motifRefus = "Compte suspendu"; }
        await s.setJSON(cleAnnonce(a.id), a);
        const i = idx.findIndex((x) => x.id === a.id); if (i >= 0) idx[i] = resume(a);
      }
      await s.setJSON("index.json", idx);
      return json({ ok: true, compte: compteVisible(u) });
    }

    if (action === "marchand" && req.method === "POST") {
      const c = (await corps()) || {};
      const nom = texte(c.nom, 60);
      const whatsapp = normaliserWhatsapp(c.whatsapp);
      if (nom.length < 2) return erreur("nom_invalide");
      if (!whatsapp) return erreur("whatsapp_invalide");
      const uidM = "m" + randomBytes(5).toString("hex");
      const u = { uid: uidM, nom, whatsapp, ville: VILLES.includes(c.ville) ? c.ville : "", confiance: c.confiance === true, bloque: false, creeLe: new Date().toISOString(), email: "" };
      await s.setJSON(cleCompte(uidM), u);
      return json({ compte: compteVisible(u) }, 201);
    }

    if (action === "signalement-traite" && req.method === "POST") {
      const c = (await corps()) || {};
      const liste = (await lireJSON(s, "signalements.json", [])) || [];
      const i = Number(c.index);
      if (Number.isInteger(i) && i >= 0 && i < liste.length && (!c.id || liste[i].id === c.id)) liste.splice(i, 1);
      await s.setJSON("signalements.json", liste);
      return json({ ok: true, signalements: liste });
    }

    if (action === "reindexer" && req.method === "POST") {
      return json({ ok: true, total: await reindexer(s) });
    }

    return erreur("action_inconnue", 404);
  } catch (e) {
    console.error("annonces", action, e);
    return erreur("erreur_serveur", 500);
  }
};

function compteVisible(u) {
  return { uid: u.uid, nom: u.nom || "", photo: u.photo || "", whatsapp: u.whatsapp || "", confiance: !!u.confiance, ville: u.ville || "" };
}

export const config = { path: "/api/annonces" };
