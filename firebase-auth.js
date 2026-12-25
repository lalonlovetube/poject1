// Firebase Authentication Service for Admin Panel (Step 2)
// Protects admin.html using Firebase Email/Password Auth

import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { app } from "./firebase-service.js";

export const auth = getAuth(app);

/**
 * Sign in Admin with Email & Password
 * @param {string} email
 * @param {string} password
 */
export async function adminLogin(email, password) {
  const userCredential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return userCredential.user;
}

/**
 * Sign out Admin
 */
export async function adminLogout() {
  await signOut(auth);
}

/**
 * Listen to Admin Auth state changes
 * @param {function} callback
 */
export function onAdminAuthChange(callback) {
  return onAuthStateChanged(auth, callback);
}

// Expose globally for non-module scripts
window.FirebaseAuth = {
  auth,
  adminLogin,
  adminLogout,
  onAdminAuthChange
};
