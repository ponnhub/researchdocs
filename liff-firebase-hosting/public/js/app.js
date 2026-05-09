/**
 * LIFF + Firestore: โหลดข้อมูลผู้ใช้จาก tenants/{tenantDocId}/members/{LINE userId}
 *
 * หมายเหตุด้านสิทธิ์: ถ้า Firestore rules บังคับ request.auth ต้องมี Firebase Auth
 * (เช่น custom token จาก backend ที่ยืนยัน LINE ID) — ไม่เช่นนั้น getDoc จะ permission-denied
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { firebaseConfig, liffId, tenantDocId, devForceMock } from "./firebase-config.js";
import { getDevMockProfile } from "./dev-mock-profile.js";

function useDevMockData() {
  if (devForceMock === true) return true;
  const qs = new URLSearchParams(location.search);
  if (qs.get("prod") === "1") return false;
  if (qs.get("dev") === "1" || qs.get("mock") === "1") return true;
  const h = location.hostname;
  return h === "localhost" || h === "127.0.0.1";
}

function isLikelyExternalBrowser() {
  const ua = (navigator.userAgent || "").toLowerCase();
  return !ua.includes(" line/");
}

function showDevBanner(on) {
  const el = document.getElementById("dev-banner");
  if (el) el.hidden = !on;
  const title = document.getElementById("topbar-title");
  if (title) title.textContent = "สมาชิก JWC67";
  const sub = document.getElementById("topbar-sub");
  if (sub) sub.textContent = on ? "ข้อมูลจำลอง (dev)" : "ข้อมูลสมาชิก";
  const qh = document.getElementById("index-questionnaire-devhint");
  if (qh) qh.hidden = !on;
}

const SELECTORS = {
  loading: document.getElementById("state-loading"),
  error: document.getElementById("state-error"),
  profile: document.getElementById("profile-card"),
  errorMessage: document.getElementById("error-message"),
  avatar: document.getElementById("avatar"),
  fields: document.getElementById("profile-fields"),
};

function show(which) {
  ["loading", "error", "profile"].forEach((key) => {
    const el = SELECTORS[key];
    if (el) el.hidden = key !== which;
  });
}

function setError(msg) {
  SELECTORS.errorMessage.textContent = msg;
  show("error");
}

function fmtTs(value) {
  if (!value) return "—";
  try {
    if (typeof value.toDate === "function") return value.toDate().toLocaleString("th-TH");
    if (value.seconds != null) return new Date(value.seconds * 1000).toLocaleString("th-TH");
  } catch (_) {
    /* ignore */
  }
  return String(value);
}

const FIELD_LABELS = [
  ["nickname", "ชื่อเล่น"],
  ["fullrankname", "ยศชื่อสกุล"],
  ["position", "ตำแหน่ง"],
  ["group", "กลุ่ม"],
];

function renderProfile(data) {
  const photo = data.photoUrl || data.pictureUrl;
  if (photo) {
    SELECTORS.avatar.src = photo;
    SELECTORS.avatar.hidden = false;
  } else {
    SELECTORS.avatar.hidden = true;
    SELECTORS.avatar.removeAttribute("src");
  }

  SELECTORS.fields.innerHTML = "";
  for (const [key, label] of FIELD_LABELS) {
    let val = data[key];
    if (val === undefined || val === null || val === "") continue;
    if (key === "mappedAt" || key === "updatedAt") val = fmtTs(val);
    if ((key === "photoUrl" || key === "pictureUrl") && typeof val === "string") {
      val = val.length > 48 ? val.slice(0, 48) + "…" : val;
    }

    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = String(val);
    SELECTORS.fields.append(dt, dd);
  }

  show("profile");
}

async function main() {
  show("loading");
  const mock = useDevMockData();
  showDevBanner(mock);

  if (mock) {
    renderProfile(getDevMockProfile());
    return;
  }

  if (!firebaseConfig?.apiKey || firebaseConfig.apiKey.includes("YOUR_")) {
    setError("ระบบยังไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง");
    return;
  }
  if (!liffId || liffId.includes("YOUR_")) {
    setError("ระบบยังไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง");
    return;
  }

  if (isLikelyExternalBrowser()) {
    const title = document.getElementById("topbar-title");
    if (title) title.textContent = "แบบสัมภาษณ์";
    const sub = document.getElementById("topbar-sub");
    if (sub) sub.hidden = true;
    show("profile");
    return;
  }

  try {
    await liff.init({ liffId });
  } catch (e) {
    setError("ไม่สามารถเริ่มต้นระบบได้ในขณะนี้");
    return;
  }

  if (!liff.isLoggedIn()) {
    liff.login();
    return;
  }

  let userId;
  try {
    const profile = await liff.getProfile();
    userId = profile.userId;
  } catch (e) {
    setError("ไม่สามารถโหลดข้อมูลผู้ใช้งานได้ในขณะนี้");
    return;
  }

  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const ref = doc(db, "tenants", tenantDocId, "members", userId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (e) {
    setError("ไม่สามารถโหลดข้อมูลผู้ใช้งานได้ในขณะนี้");
    return;
  }

  const docExists = typeof snap.exists === "function" ? snap.exists() : snap.exists;
  if (!docExists) {
    setError("ยังไม่พบข้อมูลผู้ใช้งานในระบบ");
    return;
  }

  renderProfile(snap.data());
}

main();
