/**
 * ใส่ค่าจริงจาก Firebase Console (Project settings) และ LINE Developers (LIFF ID)
 *
 * ค่าเริ่มต้น (รวม localhost): ใช้ Firebase / LIFF / Firestore จริง
 *
 * โหมดข้อมูลจำลอง (ไม่บันทึก Firestore บางจุด / แดชบอร์ดจำลอง):
 *   - ใส่ ?dev=1 หรือ ?mock=1 ใน URL
 *   - หรือตั้ง devForceMock เป็น true ด้านล่าง (อย่าเปิดบน production)
 */
export const devForceMock = false;

export const firebaseConfig = {
  apiKey: "AIzaSyC30fV5z_Ec71tnpTwR7JyJGK0l5Br3Lew",
  authDomain: "rtafsandbox.firebaseapp.com",
  databaseURL: "https://rtafsandbox.firebaseio.com",
  projectId: "rtafsandbox",
  storageBucket: "rtafsandbox.appspot.com",
  messagingSenderId: "916675373334",
  appId: "1:916675373334:web:2259c08a17ead9af510837",
  measurementId: "G-7LN2QWCZ4F"
};

export const liffId = "2008455295-A3cZ9h18";

/** Document ID ใต้ collection tenants (ตาม Console: tenants → JWC) */
export const tenantDocId = "JWC";
