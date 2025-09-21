// src/config/firebase.js
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

// Firebase configuration
// IMPORTANT: Replace these with your actual Firebase project credentials
const firebaseConfig = {
  apiKey: "AIzaSyC06a9gYnVow2Nu8QlFdyVnGIVwo6cSYUo",
  authDomain: "techethica-attendance.firebaseapp.com",
  databaseURL:
    "https://techethica-attendance-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "techethica-attendance",
  storageBucket: "techethica-attendance.firebasestorage.app",
  messagingSenderId: "305767144951",
  appId: "1:305767144951:web:f3c67ac6f29d47388962f2",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database
const database = getDatabase(app);

export { database };
export default app;
