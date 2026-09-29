# Hostinger-only deployment

This version is designed for:

**ZIP -> GitHub -> Hostinger**

There is no Netlify, Render, or Azure requirement in the new deployment.

## Architecture

- Hostinger domain: `edufileconsultancy.online`
- Hostinger Node.js application: React/Vite frontend + Node/Express backend
- Hostinger MySQL: website, CMS and CRM database
- GitHub: source repository and automatic deployment source

The Node server serves both `/api/...` and the compiled React website. The CRM remains at `/crm`.

## 1. Create the Hostinger MySQL database

In Hostinger hPanel create a new MySQL database and user.

Hostinger commonly prefixes both names, for example:

- Database: `u123456789_edufile`
- User: `u123456789_edufile`

Keep the database password private.

No manual SQL import is required for a fresh setup. On first successful start, `server/server.js` creates its tables and initial CMS seed data.

## 2. Upload this project to GitHub

Extract the ZIP. Open the **EDUFILE-CONSULTANCY-HOSTINGER** folder in VS Code.

If this is a new repository:

```bash
git init
git add .
git commit -m "Initial Edufile Hostinger website"
git branch -M main
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

## 3. Import the GitHub repository in Hostinger

Use Hostinger's Node.js / Web App deployment and select the GitHub repository.

Recommended settings:

- Framework preset: `Other`
- Branch: `main`
- Node version: `22.x`
- Root directory: project root
- Package manager: `npm`
- Build command: `npm run build`
- Output directory: `client/dist` if Hostinger asks for one
- Entry file: `server/server.js`
- Start command (if shown): `npm start`

The root build command installs both server and client dependencies and then builds Vite.

## 4. Add Hostinger environment variables

Use the real values from hPanel:

```text
NODE_ENV=production
DB_HOST=localhost
DB_PORT=3306
DB_USER=YOUR_HOSTINGER_DB_USER
DB_PASSWORD=YOUR_HOSTINGER_DB_PASSWORD
DB_NAME=YOUR_HOSTINGER_DB_NAME
DB_SSL=false

SITE_URL=https://edufileconsultancy.online
CLIENT_URL=https://edufileconsultancy.online,https://www.edufileconsultancy.online

JWT_SECRET=GENERATE_A_LONG_RANDOM_SECRET
ADMIN_EMAIL=admin@edufileconsultancy.online
ADMIN_PASSWORD=YOUR_PRIVATE_STRONG_ADMIN_PASSWORD
ADMIN_NAME=Edufile Administrator
```

Do not put real passwords into GitHub.

## 5. Deploy and verify

After the deployment is healthy, verify:

- `https://edufileconsultancy.online/health`
- `https://edufileconsultancy.online/`
- `https://edufileconsultancy.online/crm`

The health route should return JSON with `"ok": true`.

Log into `/crm` with the initial admin email/password you configured in Hostinger.

## 6. DNS/domain

Because the domain is already in the same Hostinger account, attach `edufileconsultancy.online` to the new Hostinger web application in hPanel. If Hostinger presents DNS changes, apply those there.

Only remove the old Netlify/Render/Azure resources after this Hostinger deployment is working and any data you need from the old systems has been backed up/migrated.

## Future code updates

```bash
git add .
git commit -m "Update Edufile website"
git push
```

Hostinger can then redeploy the GitHub version.
