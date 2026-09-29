# Edufile React runtime fix

This patch fixes the React runtime error `TypeError: n is not a function` caused by effect callbacks returning Promises in CRM sections.

Replace:
- `client/src/App.jsx`

Then commit and push to GitHub. Hostinger will rebuild the frontend.
