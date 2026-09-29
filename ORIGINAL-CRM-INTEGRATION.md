# EduFile Original CRM V3.0 — Website Integration

This package contains the user's actual EduFile CRM V3.0 React renderer integrated into the Hostinger website.

## URLs
- Public website: `/`
- Original CRM V3.0 web edition: `/crm/`
- Website CMS/admin: `/admin/login`

## Data compatibility
The `/crm/` app intentionally uses the same Firebase project as the desktop CRM. Existing Firebase Authentication users and Firestore collections (`clients`, `checklists`, `invoices`, `employees`, `settings`) are therefore shared between the desktop application and the website CRM.

## Browser conversions
Electron-only functions were adapted for web use:
- Electron `<webview>` -> browser `<iframe>` for the Google Sheet panel.
- Electron PDF save API -> browser Print / Save as PDF dialog.
- `whatsapp://` actions -> WhatsApp web-compatible links.
- A "Public Website" shortcut was added to the CRM sidebar.
- Responsive CSS was added for browser/tablet use.

## Firebase setup after deployment
In Firebase Console -> Authentication -> Settings -> Authorized domains, add:
1. Your temporary Hostinger preview domain.
2. `edufileconsultancy.online`
3. `www.edufileconsultancy.online` if used.

Do not delete the existing Firebase project if you want the web CRM and desktop CRM to continue sharing the same live data.

## Website database
Hostinger MySQL remains used for the public website CMS, enquiries, and website admin. It is separate from the legacy/original CRM Firestore dataset.
