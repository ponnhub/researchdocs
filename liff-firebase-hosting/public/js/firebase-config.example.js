/**
 * คัดลอกเป็น firebase-config.js แล้วใส่ค่าจริง
 * cp firebase-config.example.js firebase-config.js
 */
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxxxxxx",
};

/** LINE Developers → LIFF → LIFF ID */
export const liffId = "YOUR_LIFF_ID";

/** Document ID ใต้ collection tenants (จาก Console: tenants → JWC) */
export const tenantDocId = "JWC";
