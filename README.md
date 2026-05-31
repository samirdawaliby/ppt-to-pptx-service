# PPT → PPTX Conversion Service

Micro-service Node + LibreOffice headless qui convertit les fichiers `.ppt` (binaire OLE/CFB, ancien PowerPoint) en `.pptx` (OOXML, nouveau format).

Utilisé par [Compositeur Caplogy](https://caplogy-compositeur.pages.dev) quand un utilisateur dépose un `.ppt`.

## Pourquoi ce service existe

`.ppt` est un format binaire propriétaire des années 90 (Microsoft Compound File Binary Format). Il n'existe **aucune bibliothèque JavaScript** capable de le parser dans le navigateur. La seule façon réaliste de le lire est d'utiliser un binaire serveur comme LibreOffice.

## Endpoints

| Méthode | Route | Description |
|---------|-------|-------------|
| `GET` | `/` | Page d'info |
| `GET` | `/healthz` | Healthcheck (Render le ping) |
| `POST` | `/convert` | multipart `file` (.ppt) → renvoie le `.pptx` binaire |

### Exemple

```bash
curl -X POST -F "file=@cours.ppt" https://xxx.onrender.com/convert -o cours.pptx
```

## Limites

- Taille fichier max : **50 MB**
- Timeout conversion : **55s** (Render free coupe à ~60s)
- Mémoire : **512 MB** (Render free), LibreOffice utilise ~300-500 MB

## Déploiement sur Render.com (gratuit, sans CC)

1. Crée un compte sur https://render.com (signup avec GitHub recommandé, no CC needed pour free tier)
2. **New + → Web Service**
3. Connecte ce repo GitHub (à pousser au préalable)
4. Render détecte le `Dockerfile` automatiquement
5. Plan : **Free**, Region : **Frankfurt** (proche de Cloudflare EU)
6. Deploy → attends ~5-10 min (premier build LibreOffice est lent)
7. Tu obtiens une URL `https://ppt-to-pptx-service-xxx.onrender.com`

⚠️ **Cold start** : Render free spin-down après 15 min d'inactivité. Premier appel après idle = ~30s. OK pour usage occasionnel.

## Alternatives de déploiement gratuit

| Plateforme | Always free | CC requise | Cold start | Setup |
|---|---|---|---|---|
| **Render.com Free** | 750h/mois | Non | ~30s après idle | Très simple |
| **Oracle Cloud Always Free** | Oui (VM Ampere 4 OCPU) | Oui (vérif) | Jamais | Moyen |
| **Fly.io** | 3 VMs free | Oui (depuis 2024) | ~10s | Moyen |
| **Railway** | $5 crédit/mois | Oui | ~10s | Simple |

## Test local

```bash
docker build -t ppt-conv .
docker run -p 10000:10000 ppt-conv
curl -X POST -F "file=@test.ppt" http://localhost:10000/convert -o out.pptx
```

## Stack

- Node 20 (bookworm-slim)
- Express + Multer (upload) + CORS
- LibreOffice headless (libreoffice-impress)

## Coût réel

- Render Free : **0 €/mois** (750h gratuites, suffisant pour un service ~24/7 avec idle)
- Si quota dépassé : Starter $7/mois pour service always-on
