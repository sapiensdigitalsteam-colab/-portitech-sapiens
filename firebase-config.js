
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDFZcxQRCCTiUt1ifXQyJykfLJUj_mKVKM",
  authDomain: "portitech-sapiens.firebaseapp.com",
  projectId: "portitech-sapiens",
  storageBucket: "portitech-sapiens.firebasestorage.app",
  messagingSenderId: "169883868327",
  appId: "1:169883868327:web:ccb9934e7b8a1450454f82",
  measurementId: "G-4HY12N21MP"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

export const db = getFirestore(app);

export default app;
