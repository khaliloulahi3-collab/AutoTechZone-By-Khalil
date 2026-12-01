# AutoTechZone By Khalil – site autotechzonesn.com

Site statique publié sur Netlify depuis la branche `site`.

- `catalogue.js` : produits et services (source unique).
- `produits/<id>/`, `services/<id>/` : pages détail générées.
- `admin/` : espace photos (mot de passe = variable Netlify `ADMIN_PASSWORD`).
- `netlify/functions/` : API photos (Netlify Blobs).
