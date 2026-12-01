// Sert une photo ajoutée depuis l'espace admin : /api/photo/<produit>/<fichier>
import { getStore } from "@netlify/blobs";

export default async (req, context) => {
  const { id, fichier } = context.params || {};
  const key = `${id}/${fichier}`;
  if (!/^[a-z0-9][a-z0-9-]{1,79}\/[a-z0-9-]{4,40}\.(jpg|png|webp)$/.test(key)) return new Response("Introuvable", { status: 404 });
  const store = getStore({ name: "photos-produits" });
  const entry = await store.getWithMetadata(key, { type: "stream" });
  if (!entry) return new Response("Introuvable", { status: 404 });
  const unAn = "public, max-age=31536000, immutable";
  return new Response(entry.data, {
    headers: {
      "content-type": entry.metadata?.contentType || "image/jpeg",
      "cache-control": unAn,
      "netlify-cdn-cache-control": unAn,
      ...(entry.etag ? { etag: entry.etag } : {}),
    },
  });
};

export const config = { path: "/api/photo/:id/:fichier" };
