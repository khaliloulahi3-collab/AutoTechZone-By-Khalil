// Modifications du catalogue faites depuis l'espace admin (Netlify Blobs).
// Elles s'appliquent par-dessus catalogue.js, sans republier le site.
// GET /api/catalogue            -> { produits: { <id>: {...champs modifiés | supprime | nouveau} }, maj }
// PUT /api/catalogue  (admin)   -> enregistre une seule fiche : { id, fiche } ; fiche = null pour annuler les modifications
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

const STORE = "catalogue";
const CLE = "modifs.json";
const idValide = (id) => /^[a-z0-9][a-z0-9-]{1,79}$/.test(id || "");

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", ...extra } });

function motDePasse() {
  try { const v = globalThis.Netlify?.env?.get("ADMIN_PASSWORD"); if (v) return v; } catch { /* ignoré */ }
  return process.env.ADMIN_PASSWORD || "";
}
function autorise(req) {
  const attendu = motDePasse();
  if (!attendu) return false;
  const recu = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = createHash("sha256").update(recu).digest();
  const b = createHash("sha256").update(attendu).digest();
  return recu.length > 0 && timingSafeEqual(a, b);
}

const texte = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : undefined);

// Ne garde que les champs connus, avec des valeurs propres
function nettoyer(f) {
  if (!f || typeof f !== "object") return null;
  const out = {};
  if (f.supprime === true) out.supprime = true;
  if (f.nouveau === true) out.nouveau = true;
  const nom = texte(f.nom, 120); if (nom !== undefined) out.nom = nom;
  const desc = texte(f.description, 2000); if (desc !== undefined) out.description = desc;
  const badge = texte(f.badge, 24); if (badge !== undefined) out.badge = badge;
  if (typeof f.categorie === "string" && /^[a-z]{2,30}$/.test(f.categorie)) out.categorie = f.categorie;
  if ("prix" in f) {
    if (f.prix === null || f.prix === "") out.prix = null;
    else { const n = Math.round(Number(f.prix)); if (Number.isFinite(n) && n >= 0 && n <= 1e11) out.prix = n; }
  }
  if ("aPartirDe" in f) out.aPartirDe = f.aPartirDe === true;
  if (typeof f.cree === "string") out.cree = f.cree.slice(0, 40);
  if (out.nouveau && (!out.nom || !out.categorie)) return null;
  return out;
}

async function lire(store) {
  const d = await store.get(CLE, { type: "json" });
  return d && typeof d === "object" && d.produits ? d : { produits: {}, maj: null };
}

export default async (req) => {
  const store = getStore({ name: STORE, consistency: "strong" });

  if (req.method === "GET") {
    return json(await lire(store), 200, { "cache-control": "no-store" });
  }
  if (req.method !== "PUT") return json({ erreur: "methode_non_autorisee" }, 405);
  if (!autorise(req)) return json({ erreur: motDePasse() ? "mot_de_passe_incorrect" : "mot_de_passe_non_configure" }, 401);

  let corps;
  try { corps = await req.json(); } catch { return json({ erreur: "json_invalide" }, 400); }
  const id = corps && corps.id;
  if (!idValide(id)) return json({ erreur: "id_invalide" }, 400);

  const donnees = await lire(store);
  if (corps.fiche === null) {
    delete donnees.produits[id];
  } else {
    const f = nettoyer(corps.fiche);
    if (!f) return json({ erreur: "fiche_invalide" }, 400);
    donnees.produits[id] = f;
  }
  donnees.maj = new Date().toISOString();
  const brut = JSON.stringify(donnees);
  if (brut.length > 400000) return json({ erreur: "catalogue_trop_gros" }, 413);
  await store.setJSON(CLE, donnees);
  return json({ ok: true, maj: donnees.maj, fiche: donnees.produits[id] || null });
};

export const config = { path: "/api/catalogue" };
