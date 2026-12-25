// Firebase Firestore Service Layer (Step 1)
// Replaces Google Apps Script (apps-script.gs) for Orders, Tracking & Admin updates

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = window.FIREBASE_CONFIG || {
  apiKey: "AIzaSyAECF4Cl3sRACPO1Hs8WuFSexnPwy4oUL0",
  authDomain: "gametopupbd-4bb94.firebaseapp.com",
  projectId: "gametopupbd-4bb94",
  storageBucket: "gametopupbd-4bb94.firebasestorage.app",
  messagingSenderId: "1042857572792",
  appId: "1:1042857572792:web:4af6e1e0af81658d1af74d",
  measurementId: "G-0PZYV40BFW"
};

// Initialize Firebase & Firestore
export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

const ORDERS_COLLECTION = "orders";

/**
 * Create a new order in Firestore
 * @param {Object} orderData
 * @returns {Promise<{ok: boolean, orderId: string}>}
 */
export async function createOrder(orderData) {
  const orderId =
    orderData.orderId ||
    "ORD-" + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10);

  const payload = {
    orderId,
    game: orderData.game || "",
    packageName: orderData.packageName || "",
    price: Number(orderData.price || 0),
    playerId: orderData.playerId || "",
    serverId: orderData.serverId || "",
    contact: orderData.contact || "",
    paymentMethod: orderData.paymentMethod || "",
    trxId: orderData.trxId || "",
    status: "pending", // pending | paid | completed | cancelled
    paymentStatus: "unpaid", // unpaid | paid | failed
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await setDoc(doc(db, ORDERS_COLLECTION, orderId), payload);
  return { ok: true, orderId };
}

/**
 * Track a single order by Order ID or Transaction ID
 * @param {string} searchValue
 * @returns {Promise<Object|null>}
 */
export async function getOrder(searchValue) {
  const id = String(searchValue || "").trim();
  if (!id) return null;

  // 1. Try direct lookup by document ID (orderId)
  const docRef = doc(db, ORDERS_COLLECTION, id);
  const snap = await getDoc(docRef);
  if (snap.exists()) {
    return { id: snap.id, ...snap.data() };
  }

  // 2. Fallback: search by trxId
  const q = query(collection(db, ORDERS_COLLECTION), where("trxId", "==", id));
  const querySnap = await getDocs(q);
  if (!querySnap.empty) {
    const first = querySnap.docs[0];
    return { id: first.id, ...first.data() };
  }

  return null;
}

/**
 * Fetch all orders for Admin Panel (newest first)
 * @returns {Promise<Array<Object>>}
 */
export async function listOrders() {
  const q = query(collection(db, ORDERS_COLLECTION), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Update order status (for Admin Panel / Payment Webhook)
 * @param {string} orderId
 * @param {Object} updates
 * @returns {Promise<{ok: boolean}>}
 */
export async function updateOrderStatus(orderId, updates) {
  const docRef = doc(db, ORDERS_COLLECTION, orderId);
  await updateDoc(docRef, {
    ...updates,
    updatedAt: serverTimestamp()
  });
  return { ok: true };
}

// Expose globally for easy use inside non-module scripts
window.FirebaseService = {
  app,
  db,
  createOrder,
  getOrder,
  listOrders,
  updateOrderStatus
};
