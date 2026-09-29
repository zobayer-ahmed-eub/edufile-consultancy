# Edufile Consultancy — Hostinger Edition

A React + Vite + Node.js rebuild of `edufileconsultancy.online`, based on the supplied legacy HTML website and EduFile CRM V3 source.

## Deployment model

**ZIP -> GitHub -> Hostinger only**

- React/Vite frontend
- Node/Express backend
- Hostinger MySQL database
- One Hostinger Node.js application serves both the website and API
- Secure CRM at `/crm`
- No Netlify required
- No Render required
- No Azure required

## Included

- Responsive public website using Edufile's existing navy/coral identity
- Home, Services, Destinations, Australia/New Zealand, Packages, Resources, About and Contact
- Public enquiry forms
- Dynamic CMS
- Secure web CRM
- Clients, stages, documents, invoices and website leads
- Staff accounts and role management
- Site settings and audit log

## Hostinger deployment

Read:

`docs/HOSTINGER-DEPLOYMENT.md`

Hostinger settings use:

- Build: `npm run build`
- Entry: `server/server.js`
- Start: `npm start`
- Node: 22.x
- Database: Hostinger MySQL

## Local development

Server:

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Frontend:

```bash
cd client
cp .env.example .env
npm install
npm run dev
```

For local frontend development set `VITE_API_URL=http://localhost:5000`.

In production no `VITE_API_URL` is required because frontend and API share the same Hostinger domain.
