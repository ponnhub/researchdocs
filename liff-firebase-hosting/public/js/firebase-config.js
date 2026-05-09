/**
 * ใส่ค่าจริงจาก Firebase Console (Project settings) และ LINE Developers (LIFF ID)
 *
 * โหมดพัฒนา (ข้อมูลจำลอง ไม่เรียก LIFF/Firestore):
 *   - เปิดจาก localhost / 127.0.0.1
 *   - หรือใส่ ?dev=1 ใน URL (เช่นบน Hosting preview)
 * บังคับโปรดักชัน: ?prod=1 บน localhost จะพยายามเรียกของจริง (ต้องตั้งค่าด้านล่างให้ครบ)
 *
 * ถ้าต้องการบังคับ mock บนโดเมนจริงชั่วคราว (อย่าปล่อย true ตอน production):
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
