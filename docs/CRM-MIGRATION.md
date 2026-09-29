# Existing Electron/Firebase CRM migration

The supplied EduFile CRM V3 source uses Firebase Authentication / Firestore for existing desktop CRM data.

The new web CRM in this Hostinger project uses the same Node/Express application and the Hostinger MySQL database so the public website, CMS and CRM can run under one hosting account.

## Safe migration sequence

1. Export/back up Firestore before removing Firebase or changing the desktop CRM.
2. Keep the existing desktop CRM available while the new `/crm` portal is tested.
3. Map existing clients to the Hostinger MySQL `clients` table.
4. Map checklists/documents to `client_documents`.
5. Map invoices to `invoices`.
6. Recreate staff accounts with new passwords in `users`; do not copy Firebase password hashes.
7. Verify totals, record counts and recent client records.
8. Move staff to `https://edufileconsultancy.online/crm`.
9. Retire old Firebase resources only after the migrated data is confirmed.

Keep your original Electron CRM source ZIP separately as the reference for porting further desktop-only workflows.
