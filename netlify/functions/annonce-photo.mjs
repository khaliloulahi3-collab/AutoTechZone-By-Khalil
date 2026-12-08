// Sert une photo de petite annonce : /api/annonce-photo/<vendeur>/<fichier>
import { getStore } from "@netlify/blobs";

export default async (req, context) => {
  const { vendeur, fichier } = context.params || {};
  const cle = `${vendeur}/${fichier}`;
  if (!/^(g\d{5,30}|m[a-z0-9]{6,20})\/[a-z0-9]{6,30}\.(jpg|png|webp)$/.test(cle)) return new Response("Introuvable", { status: 404 });
  const entry = await getStore({ name: "annonces-photos" }).getWithMetadata(cle, { type: "stream" });
  if (!entry) return new Response("Introuvable", { status: 404 });
  const unAn = "public, max-age=31536000, immutable";
  return new Response(entry.data, {
    headers: {
      "content-type": entry.metadata?.contentType || "image/jpeg",
      "cache-control": unAn,
      "netlify-cdn-cache-control": unAn,
      "x-content-type-options": "nosniff",
    },
  });
};

export const config = { path: "/api/annonce-photo/:vendeur/:fichier" };
