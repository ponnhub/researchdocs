import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getFirestore, collection, getDocs, onSnapshot } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { firebaseConfig, tenantDocId, devForceMock } from "./firebase-config.js";

const ADMIN_PIN = "6767";

const EXPERIENCE_LABELS = {
  exp1: "น้อยกว่า 5 ปี",
  exp2: "5 - 10 ปี",
  exp3: "11 - 15 ปี",
  exp4: "มากกว่า 15 ปี",
};

const READY_LABELS = {
  r1: "พร้อมมาก",
  r2: "พร้อมปานกลาง",
  r3: "พร้อมน้อย",
  r4: "ยังไม่พร้อม",
};

const CHANNEL_LABELS = {
  app1: "LINE",
  app2: "WhatsApp",
  app3: "Telegram",
  app4: "Signal",
  app5: "Teams / Slack",
};

const chartRefs = {};

/** สำหรับส่งออก — อัปเดตทุกครั้งที่มี snapshot / mock */
let lastAllRowsForExport = [];

let interviewQuestionLabels = null;
let interviewQuestionLabelsPromise = null;

/** แดชบอร์ดจำลอง — เฉพาะเมื่อขอด้วย URL หรือ devForceMock */
function useMockDashboard() {
  if (devForceMock === true) return true;
  const qs = new URLSearchParams(location.search);
  return qs.get("dev") === "1" || qs.get("mock") === "1";
}

function buildMockResponses() {
  const names = [
    "น.อ.สมชาย ใจดี",
    "น.ท.วิทยา แสงทอง",
    "น.ต.ปกรณ์ ศรีสุข",
    "พ.อ.กิตติศักดิ์ วงศ์คำ",
    "พ.ท.ธนกร พูลทรัพย์",
    "พ.ต.หญิง อรทัย ประเสริฐ",
    "ร.อ.ณัฐพล บุญมี",
    "ร.ท.หญิง ปวีณา แก้วคำ",
    "จ.อ.อนันต์ ชนะชัย",
    "ส.อ.ธนพล ชูใจ",
  ];
  const positions = [
    "หัวหน้าชุดปฏิบัติการ",
    "นายทหารวางแผน",
    "ฝ่ายประสานงานภารกิจ",
    "ผู้บังคับหมวด",
    "ผู้ช่วยหัวหน้าฝ่าย",
  ];
  const exps = ["exp1", "exp2", "exp3", "exp4"];
  const channels = [
    ["app1", "app5"],
    ["app1", "app2"],
    ["app1", "app3"],
    ["app1", "app4"],
    ["app1", "app5", "app2"],
  ];
  const risks = [2, 3, 4, 5, 3, 4, 2, 5, 3, 4];
  const ready = ["r2", "r3", "r2", "r1", "r2", "r3", "r1", "r2", "r4", "r2"];

  return names.map((name, i) => ({
    id: `mock_${i + 1}`,
    formId: "jwc-interview",
    submittedAt: new Date(Date.now() - i * 86400000).toISOString(),
    source: "dev_mock",
    respondent: {
      fullRankName: name,
      position: positions[i % positions.length],
    },
    answers: {
      "q1-0": name,
      "q1-1": positions[i % positions.length],
      "q1-2": exps[i % exps.length],
      "q1-3": channels[i % channels.length],
      "q2-3": risks[i],
      "q3-3": ready[i],
      "q3-5": ["consent_yes"],
    },
  }));
}

function byCountDesc(a, b) {
  return b[1] - a[1];
}

function getDb() {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return getFirestore(app);
}

function extractFirestoreIndexUrl(err) {
  const msg = String(err?.message || err || "");
  const m = msg.match(/https:\/\/console\.firebase\.google\.com\/[^\s)]+/);
  return m ? m[0] : null;
}

async function loadResponses() {
  if (useMockDashboard()) {
    return buildMockResponses();
  }
  const db = getDb();
  const snap = await getDocs(collection(db, "tenants", tenantDocId, "interviewResponses"));
  const rows = [];
  snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
  rows.sort((a, b) => String(b.submittedAt || "").localeCompare(String(a.submittedAt || "")));
  return rows;
}

function countBy(rows, extractor) {
  const map = new Map();
  rows.forEach((r) => {
    const vals = extractor(r);
    if (Array.isArray(vals)) {
      vals.forEach((v) => map.set(v, (map.get(v) || 0) + 1));
    } else if (vals != null && vals !== "") {
      map.set(vals, (map.get(vals) || 0) + 1);
    }
  });
  return map;
}

function toChartData(counter, labelMap = {}) {
  const entries = [...counter.entries()].sort(byCountDesc);
  return {
    labels: entries.map(([k]) => labelMap[k] || k),
    values: entries.map(([, v]) => v),
  };
}

function renderKpi(rows) {
  const total = rows.length;
  const consent = rows.filter((r) => (r.answers?.q3_5 || r.answers?.["q3-5"] || r.answers?.q3_5) !== undefined);
  const consentYes = rows.filter((r) => {
    const v = r.answers?.["q3-5"];
    if (Array.isArray(v)) return v.includes("consent_yes");
    if (v && typeof v === "object" && Array.isArray(v.choices)) return v.choices.includes("consent_yes");
    return false;
  }).length;
  const risks = rows.map((r) => Number(r.answers?.["q2-3"])).filter((n) => Number.isFinite(n));
  const avgRisk = risks.length ? (risks.reduce((a, b) => a + b, 0) / risks.length).toFixed(2) : "-";

  document.getElementById("kpi-total").textContent = String(total);
  document.getElementById("kpi-consent").textContent = total ? `${consentYes}/${total}` : "-";
  document.getElementById("kpi-risk-avg").textContent = String(avgRisk);
}

function splitTestRows(rows) {
  const realRows = rows.filter((r) => r.isTestSubmission !== true);
  const testRows = rows.filter((r) => r.isTestSubmission === true);
  return { realRows, testRows };
}

function renderCharts(rows) {
  const exp = toChartData(countBy(rows, (r) => r.answers?.["q1-2"]), EXPERIENCE_LABELS);
  const ready = toChartData(countBy(rows, (r) => r.answers?.["q3-3"]), READY_LABELS);
  const risk = toChartData(countBy(rows, (r) => r.answers?.["q2-3"]));
  const channels = toChartData(
    countBy(rows, (r) => {
      const v = r.answers?.["q1-3"];
      if (Array.isArray(v)) return v;
      if (v && typeof v === "object") return [...(v.choices || []), ...(v.other ? ["other"] : [])];
      return [];
    }),
    { ...CHANNEL_LABELS, other: "อื่นๆ" }
  );

  for (const key of Object.keys(chartRefs)) {
    if (chartRefs[key]) chartRefs[key].destroy();
  }

  chartRefs.exp = new Chart(document.getElementById("chart-exp"), {
    type: "bar",
    data: { labels: exp.labels, datasets: [{ label: "จำนวนคน", data: exp.values, backgroundColor: "#06c755" }] },
    options: { responsive: true, plugins: { legend: { display: false } } },
  });
  chartRefs.channel = new Chart(document.getElementById("chart-channel"), {
    type: "doughnut",
    data: { labels: channels.labels, datasets: [{ data: channels.values }] },
    options: { responsive: true },
  });
  chartRefs.ready = new Chart(document.getElementById("chart-ready"), {
    type: "bar",
    data: { labels: ready.labels, datasets: [{ label: "จำนวนคน", data: ready.values, backgroundColor: "#2e7d32" }] },
    options: { responsive: true, plugins: { legend: { display: false } } },
  });
  chartRefs.risk = new Chart(document.getElementById("chart-risk"), {
    type: "line",
    data: { labels: risk.labels, datasets: [{ label: "จำนวนคน", data: risk.values, borderColor: "#ef5350", fill: false }] },
    options: { responsive: true },
  });
}

function fmt(v) {
  if (v == null || v === "") return "-";
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function renderSubmissions(rows) {
  const host = document.getElementById("admin-submissions");
  host.innerHTML = "";
  if (!rows.length) {
    host.innerHTML = '<p class="muted">ยังไม่มีคำตอบที่บันทึกในระบบ</p>';
    return;
  }
  rows.forEach((r, idx) => {
    const card = document.createElement("article");
    card.className = "admin-submission card";
    const who = r.respondent?.fullRankName || r.answers?.["q1-0"] || "ไม่ระบุชื่อ";
    const pos = r.respondent?.position || r.answers?.["q1-1"] || "-";
    card.innerHTML = `
      <h3 class="card__h">ชุดคำตอบ #${rows.length - idx}</h3>
      <p class="muted small">ผู้ให้ข้อมูล: ${fmt(who)} | ตำแหน่ง: ${fmt(pos)}</p>
      <p class="muted small">เวลาส่ง: ${fmt(r.submittedAt)}</p>
      <details>
        <summary>ดูคำตอบทั้งหมด</summary>
        <pre class="survey-json-out">${JSON.stringify(r.answers || {}, null, 2)}</pre>
      </details>
    `;
    host.append(card);
  });
}

function renderActiveRespondents(rows) {
  const host = document.getElementById("admin-active-respondents");
  host.innerHTML = "";
  const now = Date.now();
  const active = rows.filter((r) => {
    const t = r.lastSeenAt?.toDate ? r.lastSeenAt.toDate().getTime() : 0;
    return t && now - t < 120000;
  });
  if (!active.length) {
    host.innerHTML = '<p class="muted">ขณะนี้ยังไม่มีผู้ที่กำลังตอบแบบสัมภาษณ์</p>';
    return;
  }
  active
    .sort((a, b) => (b.lastSeenAt?.seconds || 0) - (a.lastSeenAt?.seconds || 0))
    .forEach((r) => {
      const card = document.createElement("article");
      card.className = "admin-submission card";
      card.innerHTML = `
        <p class="muted small">ผู้ให้ข้อมูล: ${fmt(r.fullRankName || "ไม่ระบุ")}</p>
        <p class="muted small">ตำแหน่ง: ${fmt(r.position || "-")}</p>
        <p class="muted small">อัปเดตล่าสุด: ${fmt(r.lastSeenAt?.toDate ? r.lastSeenAt.toDate().toLocaleString("th-TH") : "-")}</p>
      `;
      host.append(card);
    });
}

function renderDashboard(rows) {
  lastAllRowsForExport = Array.isArray(rows) ? rows : [];
  const { realRows, testRows } = splitTestRows(rows);
  renderKpi(realRows);
  renderCharts(realRows);
  renderSubmissions(realRows);
  const host = document.getElementById("admin-submissions");
  if (host && testRows.length) {
    const existing = host.querySelector("[data-admin-test-note]");
    if (existing) existing.remove();
    const note = document.createElement("p");
    note.className = "muted small";
    note.dataset.adminTestNote = "1";
    note.textContent = `มีข้อมูลทดสอบ ${testRows.length} รายการ (ไม่ถูกรวมในสรุปผลหลัก)`;
    host.prepend(note);
  } else if (host) {
    host.querySelector("[data-admin-test-note]")?.remove();
  }
}

function startRealtimeDashboard() {
  if (useMockDashboard()) {
    renderDashboard(buildMockResponses());
    renderActiveRespondents([]);
    return;
  }
  const db = getDb();
  onSnapshot(
    collection(db, "tenants", tenantDocId, "interviewResponses"),
    (snap) => {
      const rows = [];
      snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
      rows.sort((a, b) => String(b.submittedAt || "").localeCompare(String(a.submittedAt || "")));
      renderDashboard(rows);
    },
    (e) => {
      const link = extractFirestoreIndexUrl(e);
      document.getElementById("admin-submissions").innerHTML = `
        <p class="card__msg">โหลดข้อมูลไม่สำเร็จ</p>
        ${
          link
            ? `<p class="muted small">Firestore ต้องสร้างดัชนีก่อน: <a href="${link}" target="_blank" rel="noopener">กดสร้างดัชนี (index)</a></p>`
            : `<p class="muted small">${String(e?.message || e)}</p>`
        }
      `;
    }
  );
  onSnapshot(collection(db, "tenants", tenantDocId, "interviewActive"), (snap) => {
    const rows = [];
    snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
    renderActiveRespondents(rows);
  });
}

function stampForFilename() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}`;
}

/** แปลงค่า Firestore / วัตถุพิเศษให้เหมาะกับ JSON และ CSV */
function normalizeExportValue(v) {
  if (v == null) return v;
  if (typeof v.toDate === "function") {
    try {
      return v.toDate().toISOString();
    } catch {
      return String(v);
    }
  }
  if (typeof v === "object" && typeof v.seconds === "number" && v.type === "firestore/timestamp/1.0") {
    return new Date(v.seconds * 1000).toISOString();
  }
  if (Array.isArray(v)) return v.map(normalizeExportValue);
  if (typeof v === "object" && v.constructor === Object) {
    const o = {};
    for (const [k, val] of Object.entries(v)) o[k] = normalizeExportValue(val);
    return o;
  }
  return v;
}

function normalizeRowForExport(row) {
  const out = { ...row };
  for (const k of Object.keys(out)) {
    out[k] = normalizeExportValue(out[k]);
  }
  return out;
}

function csvEscape(cell) {
  const s = cell == null ? "" : String(cell);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function formatAnswerPlain(v) {
  if (v == null || v === "") return "";
  if (Array.isArray(v)) return v.join("; ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

async function ensureInterviewQuestionLabels() {
  if (interviewQuestionLabels) return interviewQuestionLabels;
  if (!interviewQuestionLabelsPromise) {
    interviewQuestionLabelsPromise = fetch("/data/interview_questionnaire.json")
      .then((r) => {
        if (!r.ok) throw new Error("โหลดไฟล์คำถามไม่สำเร็จ");
        return r.json();
      })
      .then((schema) => {
        const m = new Map();
        for (const sec of schema.sections || []) {
          for (const q of sec.questions || []) {
            if (q.id) m.set(q.id, (q.prompt || q.id).replace(/\s+/g, " ").trim());
          }
        }
        return m;
      })
      .finally(() => {
        interviewQuestionLabelsPromise = null;
      });
  }
  interviewQuestionLabels = await interviewQuestionLabelsPromise;
  return interviewQuestionLabels;
}

function collectAnswerKeys(rows) {
  const keys = new Set();
  rows.forEach((r) => {
    const ans = r.answers && typeof r.answers === "object" ? r.answers : {};
    Object.keys(ans).forEach((k) => keys.add(k));
  });
  return [...keys].sort();
}

function rowsToCsv(rows, labelMap) {
  const norm = rows.map(normalizeRowForExport);
  const ansKeys = collectAnswerKeys(norm);
  const baseCols = [
    "id",
    "submittedAt",
    "createdAt",
    "source",
    "isTestSubmission",
    "respondent_fullRankName",
    "respondent_position",
  ];
  const headers = [...baseCols, ...ansKeys.map((k) => labelMap.get(k) || k)];
  const lines = [headers.map(csvEscape).join(",")];
  for (const r of norm) {
    const ans = r.answers && typeof r.answers === "object" ? r.answers : {};
    const row = [
      r.id,
      r.submittedAt ?? "",
      r.createdAt ?? "",
      r.source ?? "",
      r.isTestSubmission === true ? "true" : r.isTestSubmission === false ? "false" : "",
      r.respondent?.fullRankName ?? "",
      r.respondent?.position ?? "",
      ...ansKeys.map((k) => formatAnswerPlain(ans[k])),
    ];
    lines.push(row.map(csvEscape).join(","));
  }
  return lines.join("\r\n");
}

function consentYesCount(rows) {
  return rows.filter((r) => {
    const v = r.answers?.["q3-5"];
    if (Array.isArray(v)) return v.includes("consent_yes");
    if (v && typeof v === "object" && Array.isArray(v.choices)) return v.choices.includes("consent_yes");
    return false;
  }).length;
}

function buildMarkdownReport(rows, labelMap) {
  const norm = rows.map(normalizeRowForExport);
  const total = norm.length;
  const cy = consentYesCount(norm);
  const risks = norm.map((r) => Number(r.answers?.["q2-3"])).filter((n) => Number.isFinite(n));
  const avgRisk = risks.length ? (risks.reduce((a, b) => a + b, 0) / risks.length).toFixed(2) : "-";

  const expCounts = countBy(norm, (r) => r.answers?.["q1-2"]);
  const readyCounts = countBy(norm, (r) => r.answers?.["q3-3"]);
  const riskDist = countBy(norm, (r) => r.answers?.["q2-3"]);
  const chCounts = countBy(norm, (r) => {
    const v = r.answers?.["q1-3"];
    if (Array.isArray(v)) return v;
    if (v && typeof v === "object") return [...(v.choices || []), ...(v.other ? ["other"] : [])];
    return [];
  });

  const lines = [];
  lines.push("# สรุปผลแบบสัมภาษณ์ JWC67");
  lines.push("");
  lines.push(`สร้างเมื่อ: ${new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}`);
  lines.push("");
  lines.push("## ภาพรวมเชิงปริมาณ");
  lines.push("");
  lines.push(`- จำนวนชุดคำตอบ: **${total}**`);
  lines.push(`- ผู้ยินยอมให้ใช้ข้อมูล (ข้อยินยอม): **${cy}** / ${total || "-"}`);
  lines.push(`- ค่าเฉลี่ยระดับความเสี่ยง (ข้อถาม q2-3): **${avgRisk}**`);
  lines.push("");
  lines.push("### ระยะเวลาปฏิบัติงาน (q1-2)");
  lines.push("");
  for (const [k, n] of [...expCounts.entries()].sort(byCountDesc)) {
    lines.push(`- ${EXPERIENCE_LABELS[k] || k}: ${n}`);
  }
  lines.push("");
  lines.push("### ช่องทางดิจิทัล (q1-3)");
  lines.push("");
  for (const [k, n] of [...chCounts.entries()].sort(byCountDesc)) {
    lines.push(`- ${CHANNEL_LABELS[k] || (k === "other" ? "อื่นๆ" : k)}: ${n}`);
  }
  lines.push("");
  lines.push("### ความพร้อมปรับตัว (q3-3)");
  lines.push("");
  for (const [k, n] of [...readyCounts.entries()].sort(byCountDesc)) {
    lines.push(`- ${READY_LABELS[k] || k}: ${n}`);
  }
  lines.push("");
  lines.push("### ระดับความเสี่ยงที่เลือก (q2-3)");
  lines.push("");
  for (const [k, n] of [...riskDist.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    lines.push(`- ระดับ ${k}: ${n} คน`);
  }
  lines.push("");
  lines.push("## รายละเอียดแต่ละชุดคำตอบ");
  lines.push("");

  norm.forEach((r, i) => {
    const who = r.respondent?.fullRankName || r.answers?.["q1-0"] || "ไม่ระบุชื่อ";
    const pos = r.respondent?.position || r.answers?.["q1-1"] || "-";
    lines.push(`### ชุดที่ ${i + 1}: ${who}`);
    lines.push("");
    lines.push(`- **ตำแหน่ง:** ${pos}`);
    lines.push(`- **แหล่งที่มา:** ${r.source || "-"}`);
    lines.push(`- **เวลาส่ง:** ${r.submittedAt || "-"}`);
    lines.push(`- **รหัสเอกสาร:** \`${r.id}\``);
    if (r.isTestSubmission) lines.push("- *(ข้อมูลทดสอบ)*");
    lines.push("");
    const ans = r.answers && typeof r.answers === "object" ? r.answers : {};
    const qids = Object.keys(ans).sort();
    for (const qid of qids) {
      const title = labelMap.get(qid) || qid;
      lines.push(`#### ${title}`);
      lines.push("");
      lines.push(String(formatAnswerPlain(ans[qid]) || "(ว่าง)").trim() || "(ว่าง)");
      lines.push("");
    }
    lines.push("---");
    lines.push("");
  });

  return lines.join("\n");
}

function triggerDownload(filename, blob) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function loadJsZip() {
  const mod = await import("https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm");
  return mod.default;
}

async function runAdminExport() {
  const status = document.getElementById("admin-export-status");
  const wantMd = document.getElementById("admin-exp-md")?.checked;
  const wantCsv = document.getElementById("admin-exp-csv")?.checked;
  const wantJson = document.getElementById("admin-exp-json")?.checked;
  const includeTest = document.getElementById("admin-exp-include-test")?.checked;

  if (!wantMd && !wantCsv && !wantJson) {
    status.textContent = "กรุณาเลือกอย่างน้อยหนึ่งรูปแบบไฟล์";
    return;
  }

  const all = lastAllRowsForExport;
  const rows = includeTest ? [...all] : splitTestRows(all).realRows;

  status.textContent = "กำลังเตรียมไฟล์…";
  let labelMap;
  try {
    labelMap = await ensureInterviewQuestionLabels();
  } catch {
    labelMap = new Map();
  }

  const stamp = stampForFilename();
  const base = `jwc67-interview_${stamp}`;
  const files = [];

  if (wantJson) {
    const body = JSON.stringify(rows.map(normalizeRowForExport), null, 2);
    files.push({ name: `${base}.json`, blob: new Blob([body], { type: "application/json;charset=utf-8" }) });
  }
  if (wantCsv) {
    const csv = rowsToCsv(rows, labelMap);
    files.push({ name: `${base}.csv`, blob: new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }) });
  }
  if (wantMd) {
    const md = buildMarkdownReport(rows, labelMap);
    files.push({ name: `${base}.md`, blob: new Blob([md], { type: "text/markdown;charset=utf-8" }) });
  }

  try {
    if (files.length === 1) {
      triggerDownload(files[0].name, files[0].blob);
    } else {
      const JSZip = await loadJsZip();
      const zip = new JSZip();
      for (const f of files) zip.file(f.name, f.blob);
      const zipped = await zip.generateAsync({ type: "blob" });
      triggerDownload(`jwc67-interview-export_${stamp}.zip`, zipped);
    }
    status.textContent = rows.length ? `ส่งออกแล้ว ${rows.length} ชุดคำตอบ` : "ส่งออกแล้ว (ยังไม่มีข้อมูลในชุดที่เลือก)";
  } catch (e) {
    status.textContent = `ส่งออกไม่สำเร็จ: ${String(e?.message || e)}`;
  }
}

function setupAdminExportUi() {
  const md = document.getElementById("admin-exp-md");
  const csv = document.getElementById("admin-exp-csv");
  const json = document.getElementById("admin-exp-json");
  const btnAll = document.getElementById("admin-exp-select-all");
  const btnNone = document.getElementById("admin-exp-select-none");
  const btnDef = document.getElementById("admin-exp-default");
  const go = document.getElementById("admin-export-btn");

  const setAll = (on) => {
    if (md) md.checked = on;
    if (csv) csv.checked = on;
    if (json) json.checked = on;
  };

  btnAll?.addEventListener("click", () => setAll(true));
  btnNone?.addEventListener("click", () => setAll(false));
  btnDef?.addEventListener("click", () => setAll(true));

  go?.addEventListener("click", () => {
    void runAdminExport();
  });
}

function unlock() {
  document.getElementById("admin-pin-card").hidden = true;
  document.getElementById("admin-dashboard").hidden = false;
  try {
    startRealtimeDashboard();
  } catch (e) {
    const link = extractFirestoreIndexUrl(e);
    document.getElementById("admin-submissions").innerHTML = `
        <p class="card__msg">โหลดข้อมูลไม่สำเร็จ</p>
        ${
          link
            ? `<p class="muted small">Firestore ต้องสร้างดัชนีก่อน: <a href="${link}" target="_blank" rel="noopener">กดสร้างดัชนี (index)</a></p>`
            : `<p class="muted small">${String(e?.message || e)}</p>`
        }
      `;
  }
}

function setupPinGate() {
  const input = document.getElementById("admin-pin-input");
  const btn = document.getElementById("admin-pin-submit");
  const err = document.getElementById("admin-pin-error");

  if (sessionStorage.getItem("admin_pin_ok") === "1") {
    unlock();
    return;
  }

  btn.addEventListener("click", () => {
    if ((input.value || "").trim() === ADMIN_PIN) {
      sessionStorage.setItem("admin_pin_ok", "1");
      err.hidden = true;
      unlock();
    } else {
      err.hidden = false;
    }
  });
}

setupAdminExportUi();
setupPinGate();
