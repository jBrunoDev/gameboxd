import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: 'AIzaSyAqFdZLmrfEv6xdDbKFMZH2Tp-f66u9aWo',
  authDomain: 'koda-gameproject.firebaseapp.com',
  projectId: 'koda-gameproject',
  storageBucket: 'koda-gameproject.firebasestorage.app',
  messagingSenderId: '621518338398',
  appId: '1:621518338398:web:5c63880e1f1da62818b7cf',
  measurementId: 'G-YZE0BPQE26',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firestore
export const db = getFirestore(app);

// Initialize Storage
export const storage = getStorage(app);

export default app;
