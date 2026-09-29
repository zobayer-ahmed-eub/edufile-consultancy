# Edufile Consultancy — Final Hostinger Production Guide

Production domain: `https://edufileconsultancy.online`

This build is designed for one Hostinger Node.js Web App deployment from GitHub.

## Final architecture

- `/` — public React/Vite website
- `/admin/login` — Hostinger website CMS/admin
- `/crm/` — original EduFile CRM V3.0 browser edition
- `/api/...` — Node/Express API for website CMS and website enquiries
- Hostinger MySQL — public website CMS/admin data
- Existing Firebase/Firestore — original CRM users and CRM records, shared with the desktop app

There is no Netlify, Render, or Azure dependency for the public website deployment.
The original CRM continues to use its existing Firebase project so the PC and browser versions stay synchronized.

## Important: custom domain cutover

The Hostinger web app currently has a temporary domain. Connect the existing domain `edufileconsultancy.online` to that Node.js application using Hostinger's **Connect domain** flow.

After the domain is connected, the old Netlify site will stop receiving traffic when DNS finishes pointing to Hostinger. Keep the old resources until the new domain is verified.

## Required Hostinger environment variables

Enter the key and value in separate Hostinger fields. Do not paste `KEY=` inside the value field.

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

JWT_SECRET=YOUR_LONG_RANDOM_SECRET
ADMIN_EMAIL=admin@edufileconsultancy.online
ADMIN_PASSWORD=YOUR_PRIVATE_STRONG_PASSWORD
ADMIN_NAME=Edufile Administrator
```

The server also defensively normalizes `SITE_URL=` / `CLIENT_URL=` if they are accidentally pasted into values, but the separate-field format above is still recommended.

## Optional CRM browser variables

The original CRM keeps the existing Firebase project configuration as fallback, so these are optional. Use them only if you want to override the project without editing source code.

```text
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_GEMINI_API_KEY=
```

If using Gemini in the browser, restrict the key appropriately in Google Cloud / API settings.

## Firebase production domain

Before testing `/crm/` on the real domain, add both domains under:

Firebase Console → Authentication → Settings → Authorized domains

```text
edufileconsultancy.online
www.edufileconsultancy.online
```

Do not delete the Firebase project if the desktop CRM still uses it.

## Hostinger build settings

```text
Framework preset: Other
Node.js: 22.x
Branch: main
Root directory: project root
Package manager: npm
Build command: npm run build
Output directory: client/dist
Entry file: server/server.js
Start command: npm start
```

## Verification after cutover

Open all of these:

- `https://edufileconsultancy.online/health`
- `https://edufileconsultancy.online/`
- `https://edufileconsultancy.online/admin/login`
- `https://edufileconsultancy.online/crm/`
- `https://edufileconsultancy.online/robots.txt`
- `https://edufileconsultancy.online/sitemap.xml`

Then test:

- public lead form
- admin login
- website settings save
- logo / favicon / hero / trade licence image change
- Services, Destinations, Packages, Resources, Team, Testimonials, FAQ, Gallery and Universities Add/Edit/Delete/Publish
- website lead status and delete
- website admin-user Add/Edit/Delete
- original CRM Firebase login and existing client data
- original CRM Smart CRM, Checklist, Docs Tracker and Invoice workflow
- mobile navigation and admin responsiveness

## Website admin vs original CRM

These are intentionally separate:

- `/admin` controls the website, website leads, branding, CMS and Hostinger website admin users.
- `/crm/` is the original EduFile CRM V3.0 and shares its Firebase data with the desktop CRM.

This prevents a second fake/empty CRM database from being confused with your actual operational CRM.
