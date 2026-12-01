# AutoTechZone By Khalil – site autotechzonesn.com

Site statique publié sur Netlify depuis la branche `main` (chaque push = une publication, 15 crédits).

- `catalogue.js` : produits et services (source unique).
- `produits/<id>/`, `services/<id>/` : pages détail générées.
- `admin/` : espace admin produits + photos (mot de passe = variable Netlify `ADMIN_PASSWORD`).
- `catalogue-live.js` + `/api/catalogue` : modifications faites depuis l’admin (Netlify Blobs), appliquées sans republier.
- `netlify/functions/` : API photos (Netlify Blobs).
