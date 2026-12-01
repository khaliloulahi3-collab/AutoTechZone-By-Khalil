// Liste, ajout et suppression des photos de produits (Netlify Blobs).
// GET  /api/photos?id=<produit>   -> photos d'un produit (public)
// GET  /api/photos?all=1          -> photos de tous les produits (public)
// GET  /api/photos?check=1        -> vérifie le mot de passe admin
// POST /api/photos                -> ajoute une photo (admin) ; en-tête X-Produit, corps = image
// DELETE /api/photos?key=<clé>    -> supprime une photo (admin)
// PUT  /api/photos                 -> choisit la photo principale (admin) ; JSON { id, url } (url null = par défaut)
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

const STORE = "photos-produits";
const MAX_OCTETS = 4.5 * 1024 * 1024;
const MAX_PAR_PRODUIT = 40;
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const idValide = (id) => /^[a-z0-9][a-z0-9-]{1,79}$/.test(id || "");
const cleValide = (k) => /^[a-z0-9][a-z0-9-]{1,79}\/[a-z0-9-]{4,40}\.(jpg|png|webp)$/.test(k || "");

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
const url = (key) => "/api/photo/" + key;
const PRINC = "_principales.json";
const normal = (u) => String(u || "").replace(/^\//, "");
const urlValide = (u) => /^images\/[a-zA-Z0-9._\/-]{1,150}\.(jpg|jpeg|png|webp)$/i.test(normal(u)) || /^api\/photo\/[a-z0-9][a-z0-9-]{1,79}\/[a-z0-9-]{4,40}\.(jpg|png|webp)$/.test(normal(u));
async function principales(store) {
  try { const d = await store.get(PRINC, { type: "json" }); return d && typeof d === "object" ? d : {}; } catch { return {}; }
}

async function lister(store, prefix) {
  const { blobs } = await store.list(prefix ? { prefix } : undefined);
  return blobs.map((b) => b.key).filter(cleValide).sort();
}

export default async (req) => {
  const store = getStore({ name: STORE, consistency: "strong" });
  const q = new URL(req.url).searchParams;

  if (req.method === "GET") {
    if (q.get("check")) {
      if (!motDePasse()) return json({ ok: false, erreur: "mot_de_passe_non_configure" }, 503);
      return autorise(req) ? json({ ok: true }) : json({ ok: false, erreur: "mot_de_passe_incorrect" }, 401);
    }
    const cache = { "cache-control": q.get("frais") ? "no-store" : "public, max-age=60" };
    if (q.get("all")) {
      const photos = {};
      for (const key of await lister(store)) {
        const id = key.split("/")[0];
        (photos[id] = photos[id] || []).push({ key, url: url(key) });
      }
      return json({ photos, principales: await principales(store) }, 200, cache);
    }
    const id = q.get("id");
    if (!idValide(id)) return json({ erreur: "id_invalide" }, 400);
    const keys = await lister(store, id + "/");
    const P = await principales(store);
    return json({ photos: keys.map((key) => ({ key, url: url(key) })), principale: P[id] || null }, 200, cache);
  }

  if (!autorise(req)) return json({ erreur: motDePasse() ? "mot_de_passe_incorrect" : "mot_de_passe_non_configure" }, 401);

  if (req.method === "POST") {
    const id = req.headers.get("x-produit");
    if (!idValide(id)) return json({ erreur: "id_invalide" }, 400);
    const type = (req.headers.get("content-type") || "").split(";")[0].trim();
    if (!TYPES[type]) return json({ erreur: "format_non_accepte" }, 415);
    const data = await req.arrayBuffer();
    if (!data.byteLength) return json({ erreur: "fichier_vide" }, 400);
    if (data.byteLength > MAX_OCTETS) return json({ erreur: "fichier_trop_lourd" }, 413);
    if ((await lister(store, id + "/")).length >= MAX_PAR_PRODUIT) return json({ erreur: "trop_de_photos" }, 409);
    const key = `${id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${TYPES[type]}`;
    await store.set(key, data, { metadata: { contentType: type, ajoute: new Date().toISOString() } });
    return json({ key, url: url(key) }, 201);
  }

  if (req.method === "DELETE") {
    const key = q.get("key");
    if (!cleValide(key)) return json({ erreur: "cle_invalide" }, 400);
    await store.delete(key);
    const P = await principales(store);
    const id = key.split("/")[0];
    if (P[id] && normal(P[id]) === normal(url(key))) { delete P[id]; await store.setJSON(PRINC, P); }
    return json({ ok: true });
  }

  if (req.method === "PUT") {
    let corps;
    try { corps = await req.json(); } catch { return json({ erreur: "json_invalide" }, 400); }
    const id = corps && corps.id;
    if (!idValide(id)) return json({ erreur: "id_invalide" }, 400);
    const P = await principales(store);
    if (corps.url == null || corps.url === "") delete P[id];
    else if (urlValide(corps.url)) P[id] = "/" + normal(corps.url);
    else return json({ erreur: "photo_invalide" }, 400);
    await store.setJSON(PRINC, P);
    return json({ ok: true, principale: P[id] || null });
  }

  return json({ erreur: "methode_non_autorisee" }, 405);
};

export const config = { path: "/api/photos" };
