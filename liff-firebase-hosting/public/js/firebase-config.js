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
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:xxxxxxxxxxxxxxxx",
};

export const liffId = "YOUR_LIFF_ID";

/** Document ID ใต้ collection tenants (ตาม Console: tenants → JWC) */
export const tenantDocId = "JWC";
