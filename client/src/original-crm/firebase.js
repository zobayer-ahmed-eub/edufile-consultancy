import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'
import { getAuth } from 'firebase/auth'

// The desktop and web CRM intentionally point to the same Firebase project.
// VITE_* values may override these defaults in Hostinger without changing source code.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyC0Tao-ErFrnhmGWOwE55v1pfpApaT4y4M',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'edufile-crm-f1c35.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'edufile-crm-f1c35',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'edufile-crm-f1c35.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '51133360646',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:51133360646:web:7f1541f25c50c86decb187'
}

const app = initializeApp(firebaseConfig)
export const db = getFirestore(app)
export const auth = getAuth(app)
