// src/firebaseConfig.js
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { getStorage } from "firebase/storage";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
    apiKey: "AIzaSyBS2hSxamTKhmrmEGSBiurjD5-LEcJ2gQc",
    authDomain: "asas-36aff.firebaseapp.com",
    projectId: "asas-36aff",
    storageBucket: "asas-36aff.firebasestorage.app",
    messagingSenderId: "237124221862",
    appId: "1:237124221862:web:56c13aaec31e64067dad67",
    measurementId: "G-EGF96HP4WB"
  };

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);
export const storage = getStorage(app);
