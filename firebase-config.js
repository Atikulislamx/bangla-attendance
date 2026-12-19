// Firebase Configuration — bangla-department-attendance
// (Client config is public by design; security is enforced by Firestore rules.)
export const firebaseConfig = {
  apiKey: "AIzaSyB77Jis0EfBEuN39AxlpkvehWGnhj8z1ZM",
  authDomain: "bangla-department-attendance.firebaseapp.com",
  projectId: "bangla-department-attendance",
  storageBucket: "bangla-department-attendance.firebasestorage.app",
  messagingSenderId: "236190683182",
  appId: "1:236190683182:web:7d891b9731600d91a44fbf"
};
export const isFirebaseConfigured = !firebaseConfig.apiKey.startsWith("PASTE_");
