# Edufile Consultancy — Final Single Production Package

This is the consolidated Hostinger production package for `edufileconsultancy.online`.

## Included
- React/Vite public website
- Node.js/Express API served from the same Hostinger app
- Hostinger MySQL-backed website CMS/admin at `/admin/login`
- Original EduFile CRM V3.0 web adaptation at `/crm/`
- Same Firebase Authentication/Firestore project as the desktop CRM
- Dynamic website content, leads, branding, SEO, institutions, team, testimonials, FAQ, gallery, packages, resources and destinations
- Production CORS handling for apex + `www`
- Environment-value normalization (prevents accidentally storing `SITE_URL=https://...` as the value)
- Browser-safe replacements for Electron-only PDF/WhatsApp/version behavior
- React effect cleanup/runtime fix applied

## CRM source basis
The CRM integration is based on the uploaded `EduFile CRM V3.0(1).zip` source.
If the desktop CRM installed on the PC has newer code than that ZIP, replace/update the CRM source before production cutover.

## Production URLs
- Public website: `https://edufileconsultancy.online/`
- Website admin: `https://edufileconsultancy.online/admin/login`
- Original CRM web edition: `https://edufileconsultancy.online/crm/`
- Health check: `https://edufileconsultancy.online/health`

## Hostinger build
- Node.js: 22.x
- Framework: Other
- Build command: `npm run build`
- Entry: `server/server.js`
- Start command: `npm start`
- Output: `client/dist`

## Required Hostinger environment variables
Values go in the Value field only — do not repeat the key name inside the value.

```text
NODE_ENV=production
DB_HOST=localhost
DB_PORT=3306
DB_USER=<hostinger mysql user>
DB_PASSWORD=<hostinger mysql password>
DB_NAME=<hostinger mysql database>
DB_SSL=false
SITE_URL=https://edufileconsultancy.online
CLIENT_URL=https://edufileconsultancy.online,https://www.edufileconsultancy.online
JWT_SECRET=<long random secret>
ADMIN_EMAIL=admin@edufileconsultancy.online
ADMIN_PASSWORD=<private strong password>
ADMIN_NAME=Edufile Administrator
```

Optional CRM AI feature:
```text
VITE_GEMINI_API_KEY=<key>
```
Note: Vite client variables are bundled into browser JavaScript. For high-security production use, move Gemini calls behind a server endpoint instead of placing a sensitive key in a VITE_* variable.

## Firebase
Keep the existing Firebase project because the web CRM uses the same CRM data/accounts as the desktop CRM.
Under Firebase Authentication > Settings > Authorized domains add:
- `edufileconsultancy.online`
- `www.edufileconsultancy.online`

## Cutover
Do not delete the old Firebase project. After the Hostinger production domain, website admin, forms and `/crm/` are verified, old Netlify/Azure resources that are no longer used can be removed.
