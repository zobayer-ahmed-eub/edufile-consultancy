# Edufile Consultancy — Final Hostinger Build

Production domain: **https://edufileconsultancy.online**

This package combines:

- React/Vite public Edufile website
- fully dynamic Hostinger website CMS/admin
- Node/Express API
- Hostinger MySQL for website content, website admin users and enquiries
- original EduFile CRM V3.0 at `/crm/`
- existing Firebase/Firestore CRM data shared with the desktop CRM

## Production URLs

- Website: `/`
- Website Admin: `/admin/login`
- Original CRM V3.0: `/crm/`
- Health: `/health`
- Sitemap: `/sitemap.xml`

## Dynamic website controls

Website admin supports Add/Edit/Delete/Publish controls for:

- Services
- Destinations
- CA Packages
- Resources
- Team
- Testimonials
- FAQs
- Gallery
- Universities / Institutions

Settings control branding/logo, favicon, hero image, social image, trade licence image, hero/about/footer text, contact details, social links and SEO defaults.

Website enquiries can be status-managed or deleted. Website admin users can be added, edited, disabled or safely deleted. Audit history is read-only.

## Original CRM

The `/crm/` application is based on the uploaded EduFile CRM V3.0 source, adapted for browser use. It intentionally uses the same Firebase project as the desktop application.

See `FINAL-HOSTINGER-DOMAIN-GUIDE.md` for the production deployment and domain cutover checklist.
