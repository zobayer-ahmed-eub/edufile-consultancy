# Edufile Consultancy — Client Reviews update

This update adds an editable client reviews feature using the existing website CMS and `cms_items` MySQL table. **It does not touch the original Firebase CRM, lead records, users, invoices, or existing website testimonials.**

## What visitors see

- A client feedback section on the homepage (up to three published reviews, in CMS display order).
- A dedicated **Reviews** navigation link, with a page at `/reviews` showing all published reviews.
- Each review displays the client's name, service used, destination/country and written comment.
- A **Write a Review** form at `/reviews#write-review` asks for those four fields and consent to public display.
- A success message confirms the submission is pending review. **Public submissions are never published automatically.**
- No example or fictional reviews are introduced. The page displays an empty state until real feedback is approved.

## How to administer reviews

1. Sign in at `https://edufileconsultancy.online/admin/login` (your existing website admin account).
2. Open the new **Client Reviews** menu item.
3. New visitor submissions appear **Pending / Hidden**. Use the eye-shaped approval control to publish, or open the edit (pencil) button to correct fields with consent.
4. Use **Add Review** if a real client gave permission to publish their comments. Enter name, service, country, comment, and set status to Published when ready.
5. Review entries can be edited, unpublished or deleted later. Previously published testimonials are retained; they may not have country information until you edit them.

Only admin/super-admin accounts may change CMS review records, matching the existing website's permissions. Visitors do not need an account to submit a review.

## Deployment through VS Code / GitHub / Hostinger

**Recommended: use the changed-files patch ZIP** with the existing GitHub repository to avoid replacing newer work.

1. Back up your Hostinger MySQL database before a production code update.
2. Extract the patch ZIP and copy its `client` and `server` folders into your existing repository root. Merge/overwrite the matching source files. Do **not** add another nested `edufile-consultancy-main` folder inside your repo. Do **not** replace live `.env` files.
3. Open the repo root in VS Code and run:

   ```powershell
   npm install --prefix client
   npm run build --prefix client
   node --check server/server.js
   git status
   git add client/src/App.jsx client/src/styles.css server/server.js CLIENT-REVIEWS-SETUP.md
   git commit -m "Add moderated Edufile client reviews"
   git push
   ```

4. Wait for your **existing** Hostinger Node.js deployment to finish, ensuring the server restarts with new API routes.
5. Visit `/reviews` and submit one test review. Check that it is **not public** until you approve it in **Admin → Client Reviews**. Then confirm its name, service, country and comment appear on the Reviews page and homepage.

### Technical notes

- New API: `POST /api/public/reviews`, validated and rate limited to six requests per hour per client IP. A hidden honeypot field helps filter automated submissions.
- Existing published CMS `testimonial` records are displayed and still editable. Country is stored in the existing `cms_items.data_json` field, requiring **no new table or manual SQL migration**.
- The CMS admin CRUD preserves `data_json` on saves, including country metadata.
- The `/testimonials` URL still works for existing links.
- Public forms require explicit consent, and comments are rendered as ordinary React text (not raw HTML).
- The supplied repository has no existing build dependencies installed inside the ZIP. The source passes JSX parsing and Node syntax checks; a full Vite build and live MySQL test must happen in your environment.
- If Hostinger uses cached frontend assets, clear your browser cache or hard refresh after deployment.
