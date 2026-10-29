# Edufile Consultancy — 1–5 Star Review Ratings

This is an incremental update to the previously delivered **Edufile Client Reviews** system. It adds ratings to the *existing* `/reviews` form and Admin → Client Reviews; it does not create a second reviews system.

## What's included

- Visitors choose **1–5 stars** before submitting a review, along with name, service, country and comment.
- The backend validates that the rating is a whole number from 1 to 5, then stores it with `country` and `source` in the existing `cms_items.data_json` field. Public submissions continue to be **pending approval**.
- Approved reviews display filled gold stars and `N/5` on the homepage and `/reviews` page.
- Admin → Client Reviews displays the rating in a new table column and lets admins select stars when adding/editing a review.
- **Legacy reviews are not given invented ratings.** They remain unrated until you choose one while editing them in Admin.
- Existing comment records, settings, staff, CRM and database tables remain intact. **No schema migration needed.**

## Install: existing GitHub repository

The recommended ZIP is **Edufile-Star-Ratings-GitHub-Patch.zip** and contains three updated files + this guide. It assumes the previous Client Reviews patch is already deployed or has been merged into your repository.

1. In VS Code open your actual **Git-cloned** directory (for example `D:\Websites\edufile-github`). Confirm it is the correct repo:

   ```powershell
   git remote -v
   git status
   ```

2. Back up the live database and any newer code. Extract the ZIP. Copy its `client/src/App.jsx`, `client/src/styles.css`, `server/server.js` and `STAR-RATINGS-SETUP.md` into the matching paths in your Git repo. Do not create a nested `edufile-consultancy-main` folder in the repo. Avoid replacing `.env`, Git metadata or database files.
3. Review modifications and verify the build:

   ```powershell
   git diff --stat
   git diff -- client/src/App.jsx server/server.js
   npm install --prefix client
   npm run build --prefix client
   node --check server/server.js
   ```

4. If all checks pass, commit and push:

   ```powershell
   git add client/src/App.jsx client/src/styles.css server/server.js STAR-RATINGS-SETUP.md
   git commit -m "Add 1-5 star ratings to client reviews"
   git push
   ```

5. Once the existing Hostinger integration redeploys and restarts your Node server, open `https://edufileconsultancy.online/reviews` and submit a **test review** with a 4-star rating. It must **not** appear publicly until approved. In Admin → Client Reviews, verify the review is pending, displays 4/5, and can be approved. Verify 4/5 is visible on public cards afterward.

## Technical details

- No new npm dependencies.
- Both frontend and backend files are updated: deploying only the frontend will cause review submission failures until the backend supports the rating.
- The `rating` value is saved as JSON metadata, e.g. `{"country":"Australia","rating":4,"source":"client-submission"}`. No migration, deletion or reseeding is required.
- Previously published reviews without a rating show no public stars (not an assumed 5/5). In Admin they show **Not rated**. The administrator may assign the verified rating.
- Native radio buttons are used in an accessible star selector for keyboard support; the UI displays gold stars once selected.
- The source has passed TS JSX parsing, Node.js syntax and CSS parsing. **A full Vite build and live database verification have not been performed here**; run the commands on your computer.

If your current GitHub repository has changed independently since the previous reviews patch, *do not blindly overwrite App.jsx or server.js*: merge the differences to preserve newer features.
