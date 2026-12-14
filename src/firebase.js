import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBRP0KSVjhMT5yQSssYh5XnYLtzlJJE5P8",
  authDomain: "quanlythuchi-7e095.firebaseapp.com",
  projectId: "quanlythuchi-7e095",
  storageBucket: "quanlythuchi-7e095.firebasestorage.app",
  messagingSenderId: "240648948538",
  appId: "1:240648948538:web:320e9331dc47797d45de03",
  measurementId: "G-TJ1N90F5YR"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = initializeFirestore(app, {
  experimentalForceLongPolling: true
});
