/**
 * โหลด public/data/questionnaire.json แล้วเรนเดอร์แบบฟอร์ม (โครงคล้าย Google Forms)
 * เปลี่ยนไฟล์คำถาม: ?src=/data/อื่น.json
 */
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  collection,
  addDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { firebaseConfig, liffId, tenantDocId } from "./firebase-config.js";

function useDevMockData() {
  const qs = new URLSearchParams(location.search);
  if (qs.get("prod") === "1") return false;
  if (qs.get("dev") === "1" || qs.get("mock") === "1") return true;
  const h = location.hostname;
  return h === "localhost" || h === "127.0.0.1";
}

function showDevBanner(on) {
  const el = document.getElementById("dev-banner");
  if (el) el.hidden = !on;
}

function isLikelyExternalBrowser() {
  const ua = (navigator.userAgent || "").toLowerCase();
  return !ua.includes(" line/");
}

/** เฉพาะ dev: ข้อความ path ไฟล์, hint เกี่ยวกับ Firestore ฯลฯ — บน Hosting ผู้ใช้จะไม่เห็น */
function applySurveyDevChrome(isDev) {
  showDevBanner(isDev);
  const paths = document.getElementById("survey-topbar-devpaths");
  if (paths) paths.hidden = !isDev;
  const fireHint = document.getElementById("survey-firestore-hint");
  if (fireHint) fireHint.hidden = !isDev;
}

function el(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== undefined && v !== null) node.setAttribute(k, v);
  });
  return node;
}

const TYPE_ALIASES = {
  short_answer: "text_short",
  paragraph: "text_long",
  multiple_choice: "single",
  checkboxes: "multiple",
  linear_scale: "scale",
  dropdown_list: "dropdown",
  list: "dropdown",
  choice_grid: "grid_single",
  checkbox_grid: "grid_multiple",
};

function qType(q) {
  return TYPE_ALIASES[q.type] || q.type;
}

/** รองรับทั้ง min/max ที่ราก และแบบซ้อนใน scale: { min, max, ... } */
function scaleProps(q) {
  const s = q.scale && typeof q.scale === "object" ? q.scale : {};
  return {
    min: s.min ?? q.min ?? 1,
    max: s.max ?? q.max ?? 5,
    step: s.step ?? q.step ?? 1,
    minLabel: s.minLabel ?? q.minLabel,
    maxLabel: s.maxLabel ?? q.maxLabel,
    default: s.default ?? q.default,
  };
}

/** บล็อกที่ไม่มีคำตอบ — ไม่นับเลขข้อ */
function isPresentationOnly(q) {
  const t = qType(q);
  return t === "description" || t === "static_text" || t === "image" || t === "divider";
}

function collectAnswerQuestions(schema) {
  const out = [];
  for (const sec of schema.sections || []) {
    for (const q of sec.questions || []) {
      if (!isPresentationOnly(q)) out.push(q);
    }
  }
  return out;
}

function appendQuestionHead(wrap, q, legendText) {
  const head = el("div", "survey-q__head");
  const title = el("div", "survey-q__title");
  title.textContent = legendText;
  head.append(title);
  if (q.required) {
    const req = el("span", "survey-q__required", { "aria-hidden": "true" });
    req.textContent = "*";
    head.append(req);
  }
  wrap.append(head);
  if (q.helpText) {
    const help = el("p", "survey-q__help muted small");
    help.textContent = q.helpText;
    wrap.append(help);
  }
}

function optionsLayoutClass(q) {
  const layout = q.layout || "vertical";
  return layout === "horizontal" ? "survey-options survey-options--horizontal" : "survey-options survey-options--stack";
}

const OTHER_VALUE = "__other__";

function attachOtherFieldListeners(container, inputName, otherRow, isRadio) {
  const inp = otherRow.querySelector(".survey-other-input");
  const toggle = () => {
    let show = false;
    if (isRadio) {
      const sel = container.querySelector(`input[type="radio"][name="${inputName}"]:checked`);
      show = sel?.value === OTHER_VALUE;
    } else {
      show = !!container.querySelector(
        `input[type="checkbox"][name="${inputName}[]"][value="${OTHER_VALUE}"]:checked`
      );
    }
    otherRow.hidden = !show;
    if (!show && inp) inp.value = "";
  };
  container.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach((node) => {
    node.addEventListener("change", toggle);
  });
}

function renderChoiceOtherInput(q, inputName, wrapClass) {
  const otherLabel = q.otherLabel || "อื่นๆ โปรดระบุ:";
  const row = el("div", wrapClass || "survey-other-row");
  row.hidden = true;
  const idOther = `${inputName}_other`;
  const inp = el("input", "survey-input survey-other-input", {
    type: "text",
    name: idOther,
    id: idOther,
    placeholder: q.otherPlaceholder || "",
    autocomplete: "off",
  });
  const lab = el("label", "survey-other-label small muted", { for: idOther });
  lab.textContent = otherLabel;
  row.append(lab, inp);
  return row;
}

function renderQuestion(q, displayIndex) {
  const t = qType(q);
  const inputName = `q_${q.id}`;
  const legendText = `${displayIndex}. ${q.prompt || "(ไม่มีข้อความคำถาม)"}`;

  if (t === "description" || t === "static_text") {
    const box = el("div", "survey-block survey-block--description");
    const inner = el("div", "survey-description muted");
    inner.style.whiteSpace = "pre-wrap";
    inner.textContent = q.content || q.prompt || "";
    box.append(inner);
    return box;
  }

  if (t === "divider") {
    return el("hr", "survey-divider");
  }

  if (t === "image") {
    const box = el("div", "survey-block survey-block--image");
    const src = q.imageUrl || q.url || "";
    if (src) {
      const img = el("img", "survey-image", { src, alt: q.alt || "" });
      if (q.maxWidth) img.style.maxWidth = `${q.maxWidth}px`;
      box.append(img);
    }
    if (q.caption) {
      const cap = el("p", "survey-image-caption small muted");
      cap.textContent = q.caption;
      box.append(cap);
    }
    return box;
  }

  if (t === "single") {
    const fs = el("fieldset", "survey-q survey-fieldset");
    const legend = el("legend", "survey-q__legend");
    legend.textContent = legendText;
    if (q.required) {
      const req = el("span", "survey-q__required", { "aria-hidden": "true" });
      req.textContent = " *";
      legend.append(req);
    }
    fs.append(legend);
    if (q.helpText) {
      const help = el("p", "survey-q__help muted small");
      help.textContent = q.helpText;
      fs.append(help);
    }
    const opts = el("div", optionsLayoutClass(q));
    for (const opt of q.options || []) {
      const id = `${inputName}_${opt.id}`;
      const row = el("label", "survey-option");
      const inp = el("input", "", { type: "radio", name: inputName, value: opt.id, id });
      if (q.required && !(q.allowOther === true)) inp.required = true;
      if (opt.checked === true || q.default === opt.id) inp.checked = true;
      row.append(inp);
      const span = el("span", "");
      span.textContent = opt.label ?? opt.id;
      row.append(span);
      opts.append(row);
    }
    if (q.allowOther === true) {
      const oid = `${inputName}_${OTHER_VALUE}`;
      const row = el("label", "survey-option");
      const inp = el("input", "", { type: "radio", name: inputName, value: OTHER_VALUE, id: oid });
      row.append(inp);
      const span = el("span", "");
      span.textContent = q.otherChoiceLabel || "อื่นๆ:";
      row.append(span);
      opts.append(row);
    }
    fs.append(opts);
    if (q.allowOther === true) {
      const otherRow = renderChoiceOtherInput(q, inputName);
      fs.append(otherRow);
      attachOtherFieldListeners(fs, inputName, otherRow, true);
    }
    return fs;
  }

  if (t === "multiple") {
    const fs = el("fieldset", "survey-q survey-fieldset");
    const legend = el("legend", "survey-q__legend");
    legend.textContent = legendText;
    if (q.required) {
      const req = el("span", "survey-q__required", { "aria-hidden": "true" });
      req.textContent = " *";
      legend.append(req);
    }
    fs.append(legend);
    if (q.helpText) {
      const help = el("p", "survey-q__help muted small");
      help.textContent = q.helpText;
      fs.append(help);
    }
    const opts = el("div", optionsLayoutClass(q));
    for (const opt of q.options || []) {
      const id = `${inputName}_${opt.id}`;
      const row = el("label", "survey-option");
      const inp = el("input", "", { type: "checkbox", name: `${inputName}[]`, value: opt.id, id });
      if (opt.checked === true) inp.checked = true;
      row.append(inp);
      const span = el("span", "");
      span.textContent = opt.label ?? opt.id;
      row.append(span);
      opts.append(row);
    }
    if (q.allowOther === true) {
      const oid = `${inputName}_${OTHER_VALUE}`;
      const row = el("label", "survey-option");
      const inp = el("input", "", { type: "checkbox", name: `${inputName}[]`, value: OTHER_VALUE, id: oid });
      row.append(inp);
      const span = el("span", "");
      span.textContent = q.otherChoiceLabel || "อื่นๆ:";
      row.append(span);
      opts.append(row);
    }
    fs.append(opts);
    if (q.allowOther === true) {
      const otherRow = renderChoiceOtherInput(q, inputName);
      fs.append(otherRow);
      attachOtherFieldListeners(fs, inputName, otherRow, false);
    }
    return fs;
  }

  if (t === "dropdown") {
    const wrap = el("div", "survey-q");
    appendQuestionHead(wrap, q, legendText);
    const sel = el("select", "survey-select survey-input", { name: inputName, id: inputName });
    if (!q.required) {
      sel.append(new Option(q.placeholder || "เลือก…", ""));
    }
    for (const opt of q.options || []) {
      sel.append(new Option(opt.label ?? opt.id, opt.id));
    }
    if (q.required) sel.required = true;
    wrap.append(sel);
    return wrap;
  }

  const wrap = el("div", "survey-q");
  appendQuestionHead(wrap, q, legendText);

  if (t === "text_short") {
    const inputKind = q.inputKind || q.inputType || "text";
    const allowed = ["text", "email", "url", "tel"];
    const ty = allowed.includes(inputKind) ? inputKind : "text";
    const inp = el("input", "survey-input", {
      type: ty,
      name: inputName,
      id: inputName,
      placeholder: q.placeholder || "",
      maxlength: q.maxLength != null ? String(q.maxLength) : undefined,
      minlength: q.minLength != null ? String(q.minLength) : undefined,
      pattern: q.pattern || q.validation?.pattern || undefined,
      inputmode: q.inputmode || undefined,
    });
    if (q.required) inp.required = true;
    wrap.append(inp);
    return wrap;
  }

  if (t === "text_long") {
    const ta = el("textarea", "survey-input survey-textarea", {
      name: inputName,
      id: inputName,
      placeholder: q.placeholder || "",
      rows: String(q.rows || 4),
      maxlength: q.maxLength != null ? String(q.maxLength) : undefined,
      minlength: q.minLength != null ? String(q.minLength) : undefined,
    });
    if (q.required) ta.required = true;
    wrap.append(ta);
    return wrap;
  }

  if (t === "scale") {
    const sp = scaleProps(q);
    const row = el("div", "survey-scale");
    const minL = el("span", "survey-scale__edge small muted");
    minL.textContent = sp.minLabel || String(sp.min);
    const maxL = el("span", "survey-scale__edge small muted");
    maxL.textContent = sp.maxLabel || String(sp.max);
    const range = el("input", "survey-range", {
      type: "range",
      name: inputName,
      id: inputName,
      min: String(sp.min),
      max: String(sp.max),
      step: String(sp.step),
      value: String(sp.default ?? sp.min),
    });
    const out = el("output", "survey-scale__value", { for: inputName });
    out.textContent = range.value;
    range.addEventListener("input", () => {
      out.textContent = range.value;
    });
    row.append(minL, range, maxL);
    wrap.append(row, out);
    return wrap;
  }

  if (t === "rating") {
    const maxStars = Math.min(10, Math.max(2, Number(q.maxStars) || 5));
    const grp = el("div", "survey-options survey-options--horizontal survey-rating-row");
    grp.setAttribute("role", "radiogroup");
    grp.setAttribute("aria-label", q.prompt || "ให้คะแนน");
    for (let n = 1; n <= maxStars; n += 1) {
      const sid = `${inputName}_s${n}`;
      const row = el("label", "survey-option survey-rating-opt");
      const inp = el("input", "", {
        type: "radio",
        name: inputName,
        value: String(n),
        id: sid,
      });
      if (q.required && n === maxStars) inp.required = true;
      row.append(inp);
      const span = el("span", "");
      span.textContent = `${n} ★`;
      row.append(span);
      grp.append(row);
    }
    wrap.append(grp);
    return wrap;
  }

  if (t === "number") {
    const inp = el("input", "survey-input", {
      type: "number",
      name: inputName,
      id: inputName,
      placeholder: q.placeholder || "",
      min: q.min != null ? String(q.min) : undefined,
      max: q.max != null ? String(q.max) : undefined,
      step: q.step != null ? String(q.step) : "any",
    });
    if (q.required) inp.required = true;
    wrap.append(inp);
    return wrap;
  }

  if (t === "date") {
    const inp = el("input", "survey-input", {
      type: "date",
      name: inputName,
      id: inputName,
      min: q.min || undefined,
      max: q.max || undefined,
    });
    if (q.required) inp.required = true;
    wrap.append(inp);
    return wrap;
  }

  if (t === "time") {
    const inp = el("input", "survey-input", {
      type: "time",
      name: inputName,
      id: inputName,
      step: q.step != null ? String(q.step) : undefined,
    });
    if (q.required) inp.required = true;
    wrap.append(inp);
    return wrap;
  }

  if (t === "datetime") {
    const inp = el("input", "survey-input", {
      type: "datetime-local",
      name: inputName,
      id: inputName,
      min: q.min || undefined,
      max: q.max || undefined,
    });
    if (q.required) inp.required = true;
    wrap.append(inp);
    return wrap;
  }

  if (t === "grid_single") {
    const rows = q.rows || [];
    const cols = q.columns || q.options || [];
    const tableWrap = el("div", "survey-grid-wrap");
    const table = el("table", "survey-grid");
    const thead = el("thead");
    const trh = el("tr");
    trh.append(el("th", "survey-grid__corner"));
    for (const c of cols) {
      const th = el("th", "survey-grid__colhead small");
      th.textContent = c.label ?? c.id;
      trh.append(th);
    }
    thead.append(trh);
    table.append(thead);
    const tbody = el("tbody");
    for (const row of rows) {
      const tr = el("tr");
      const th = el("th", "survey-grid__rowhead");
      th.textContent = row.label ?? row.id;
      tr.append(th);
      for (const c of cols) {
        const td = el("td", "survey-grid__cell");
        const nm = `${inputName}_${row.id}`;
        const cid = `${nm}_${c.id}`;
        const inp = el("input", "survey-grid__radio", {
          type: "radio",
          name: nm,
          value: c.id,
          id: cid,
        });
        if (q.required && q.requireEachRow !== false) inp.required = true;
        const lab = el("label", "survey-grid__hit", { for: cid });
        lab.append(inp);
        td.append(lab);
        tr.append(td);
      }
      tbody.append(tr);
    }
    table.append(tbody);
    tableWrap.append(table);
    wrap.append(tableWrap);
    return wrap;
  }

  if (t === "grid_multiple") {
    const rows = q.rows || [];
    const cols = q.columns || q.options || [];
    const tableWrap = el("div", "survey-grid-wrap");
    const table = el("table", "survey-grid survey-grid--multi");
    const thead = el("thead");
    const trh = el("tr");
    trh.append(el("th", "survey-grid__corner"));
    for (const c of cols) {
      const th = el("th", "survey-grid__colhead small");
      th.textContent = c.label ?? c.id;
      trh.append(th);
    }
    thead.append(trh);
    table.append(thead);
    const tbody = el("tbody");
    for (const row of rows) {
      const tr = el("tr");
      const th = el("th", "survey-grid__rowhead");
      th.textContent = row.label ?? row.id;
      tr.append(th);
      for (const c of cols) {
        const td = el("td", "survey-grid__cell");
        const nm = `${inputName}_${row.id}[]`;
        const cid = `${inputName}_${row.id}_${c.id}`;
        const inp = el("input", "survey-grid__check", {
          type: "checkbox",
          name: nm,
          value: c.id,
          id: cid,
        });
        const lab = el("label", "survey-grid__hit", { for: cid });
        lab.append(inp);
        td.append(lab);
        tr.append(td);
      }
      tbody.append(tr);
    }
    table.append(tbody);
    tableWrap.append(table);
    wrap.append(tableWrap);
    return wrap;
  }

  const unk = el("p", "survey-q__warn muted");
  unk.textContent = `ยังไม่รองรับ type "${q.type}" — ดูรายการใน questionnaire.json หรือ survey-app.js`;
  wrap.append(unk);
  return wrap;
}

function gatherAnswers(schema, form) {
  const answers = {};
  for (const q of collectAnswerQuestions(schema)) {
    const t = qType(q);
    const inputName = `q_${q.id}`;
    if (t === "single") {
      const sel = form.querySelector(`input[name="${inputName}"]:checked`);
      if (!sel) answers[q.id] = null;
      else if (sel.value === OTHER_VALUE && q.allowOther) {
        const ot = form.querySelector(`input[name="${inputName}_other"]`);
        answers[q.id] = { other: true, text: (ot?.value || "").trim() };
      } else answers[q.id] = sel.value;
    } else if (t === "multiple") {
      const sels = form.querySelectorAll(`input[name="${inputName}[]"]:checked`);
      const vals = [...sels].map((x) => x.value);
      const otherOn = vals.includes(OTHER_VALUE);
      const rest = vals.filter((v) => v !== OTHER_VALUE);
      if (otherOn && q.allowOther) {
        const ot = form.querySelector(`input[name="${inputName}_other"]`);
        answers[q.id] = { choices: rest, other: true, otherText: (ot?.value || "").trim() };
      } else answers[q.id] = vals;
    } else if (t === "dropdown") {
      const sel = form.querySelector(`select[name="${inputName}"]`);
      const v = sel?.value;
      answers[q.id] = v === "" || v == null ? null : v;
    } else if (t === "text_short" || t === "text_long") {
      const inp = form.querySelector(`[name="${inputName}"]`);
      answers[q.id] = inp ? inp.value.trim() : "";
    } else if (t === "scale") {
      const inp = form.querySelector(`[name="${inputName}"]`);
      answers[q.id] = inp ? Number(inp.value) : null;
    } else if (t === "rating") {
      const sel = form.querySelector(`input[name="${inputName}"]:checked`);
      answers[q.id] = sel ? Number(sel.value) : null;
    } else if (t === "number") {
      const inp = form.querySelector(`[name="${inputName}"]`);
      const v = inp?.value;
      answers[q.id] = v === "" || v == null ? null : Number(v);
    } else if (t === "date" || t === "time" || t === "datetime") {
      const inp = form.querySelector(`[name="${inputName}"]`);
      answers[q.id] = inp ? inp.value : "";
    } else if (t === "grid_single") {
      const obj = {};
      for (const row of q.rows || []) {
        const nm = `${inputName}_${row.id}`;
        const picked = form.querySelector(`input[name="${nm}"]:checked`);
        obj[row.id] = picked ? picked.value : null;
      }
      answers[q.id] = obj;
    } else if (t === "grid_multiple") {
      const obj = {};
      for (const row of q.rows || []) {
        const nm = `${inputName}_${row.id}[]`;
        const picked = form.querySelectorAll(`input[name="${nm}"]:checked`);
        obj[row.id] = [...picked].map((x) => x.value);
      }
      answers[q.id] = obj;
    } else {
      answers[q.id] = null;
    }
  }
  return answers;
}

function validateRequired(schema, answers) {
  const missing = [];
  for (const q of collectAnswerQuestions(schema)) {
    if (!q.required) continue;
    const t = qType(q);
    const v = answers[q.id];

    if (t === "single") {
      if (v == null) missing.push(q.id);
      else if (typeof v === "object" && v.other && !(v.text && String(v.text).trim())) missing.push(q.id);
      continue;
    }
    if (t === "multiple") {
      if (v == null) missing.push(q.id);
      else if (Array.isArray(v) && v.length === 0) missing.push(q.id);
      else if (typeof v === "object" && !Array.isArray(v)) {
        const has =
          (Array.isArray(v.choices) && v.choices.length > 0) ||
          (v.other === true && v.otherText && String(v.otherText).trim());
        if (!has) missing.push(q.id);
      }
      continue;
    }
    if (t === "grid_single") {
      if (!v || typeof v !== "object") {
        missing.push(q.id);
        continue;
      }
      const rows = q.rows || [];
      if (q.requireEachRow === false) {
        const any = rows.some((row) => v[row.id] != null && v[row.id] !== "");
        if (!any) missing.push(q.id);
        continue;
      }
      const bad = rows.some((row) => v[row.id] == null || v[row.id] === "");
      if (bad) missing.push(q.id);
      continue;
    }
    if (t === "grid_multiple") {
      if (!v || typeof v !== "object") {
        missing.push(q.id);
        continue;
      }
      const rows = q.rows || [];
      if (q.requireEachRow === false) {
        const any = rows.some((row) => Array.isArray(v[row.id]) && v[row.id].length > 0);
        if (!any) missing.push(q.id);
        continue;
      }
      const bad = rows.some((row) => !Array.isArray(v[row.id]) || v[row.id].length === 0);
      if (bad) missing.push(q.id);
      continue;
    }

    if (v == null || v === "" || (Array.isArray(v) && v.length === 0)) missing.push(q.id);
  }
  return missing;
}

async function loadSchema(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`โหลด ${url} ไม่ได้ (${res.status})`);
  return res.json();
}

function renderSchema(schema) {
  document.getElementById("survey-title").textContent = schema.title || "แบบสอบถาม";
  const desc = document.getElementById("survey-desc");
  desc.textContent = schema.description || "";
  desc.hidden = !schema.description;

  const root = document.getElementById("survey-sections");
  root.innerHTML = "";

  const hasAny = (schema.sections || []).some((s) => (s.questions || []).length > 0);
  if (!hasAny) {
    const p = el("p", "muted");
    p.textContent = "ยังไม่มีคำถามใน questionnaire.json — เพิ่มใน sections[].questions";
    root.append(p);
    return;
  }

  let displayIndex = 0;
  for (const sec of schema.sections || []) {
    const questions = sec.questions || [];
    if (!questions.length) continue;

    const secEl = el("section", "survey-section card");
    if (sec.title) {
      const h = el("h2", "survey-section__title card__h");
      h.textContent = sec.title;
      secEl.append(h);
    }
    if (sec.description) {
      const sd = el("p", "survey-section__desc muted small");
      sd.style.whiteSpace = "pre-wrap";
      sd.textContent = sec.description;
      secEl.append(sd);
    }
    const body = el("div", "survey-section__body");
    for (const q of questions) {
      if (isPresentationOnly(q)) {
        body.append(renderQuestion(q, displayIndex));
      } else {
        displayIndex += 1;
        body.append(renderQuestion(q, displayIndex));
      }
    }
    secEl.append(body);
    root.append(secEl);
  }
}

function isFirebaseConfigured() {
  return !!firebaseConfig?.apiKey && !firebaseConfig.apiKey.includes("YOUR_");
}

function isLiffConfigured() {
  return !!liffId && !liffId.includes("YOUR_");
}

function composeFullRankName(member) {
  if (!member || typeof member !== "object") return "";
  if (member.fullrankname) return String(member.fullrankname).trim();
  if (member.rank && member.fullname) return `${member.rank} ${member.fullname}`.trim();
  if (member.fullname) return String(member.fullname).trim();
  if (member.displayName) return String(member.displayName).trim();
  return "";
}

function prefillInterviewFields(form, member) {
  if (!member || typeof member !== "object") return;
  const fullRankName = composeFullRankName(member);
  const position = member.position ? String(member.position).trim() : "";

  const nameInput = form.querySelector('input[name="q_q1-0"]');
  if (nameInput && !nameInput.value && fullRankName) {
    nameInput.value = fullRankName;
  }

  const positionInput = form.querySelector('input[name="q_q1-1"]');
  if (positionInput && !positionInput.value && position) {
    positionInput.value = position;
  }
}

function getOrInitDb() {
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  return getFirestore(app);
}

function buildActiveSessionId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `sess_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function currentRespondentDraft(form) {
  const fullRankName = (form.querySelector('input[name="q_q1-0"]')?.value || "").trim();
  const position = (form.querySelector('input[name="q_q1-1"]')?.value || "").trim();
  return { fullRankName, position };
}

function extractFirestoreIndexUrl(err) {
  const msg = String(err?.message || err || "");
  const m = msg.match(/https:\/\/console\.firebase\.google\.com\/[^\s)]+/);
  return m ? m[0] : null;
}

async function fetchMemberProfileForPrefill(isDevMode) {
  // local/dev mode intentionally stays offline for quick UI iteration
  if (isDevMode) return null;
  if (isLikelyExternalBrowser()) return null;
  if (!isFirebaseConfigured() || !isLiffConfigured()) return null;
  if (!window.liff) return null;

  await liff.init({ liffId });

  // If opened outside LINE app, skip LIFF auth/prefill and let user fill manually.
  if (!liff.isInClient()) {
    return null;
  }

  if (!liff.isLoggedIn()) {
    liff.login();
    return null;
  }

  const profile = await liff.getProfile();
  const userId = profile?.userId;
  if (!userId) return null;

  const db = getOrInitDb();
  const ref = doc(db, "tenants", tenantDocId, "members", userId);
  const snap = await getDoc(ref);
  const exists = typeof snap.exists === "function" ? snap.exists() : snap.exists;
  if (!exists) return null;
  return snap.data();
}

async function saveResponseToFirestore(payload, isDevMode, isTestMode) {
  if (isDevMode && !isTestMode) return { skipped: true, reason: "dev_mode" };
  if (!isFirebaseConfigured()) return { skipped: true, reason: "firebase_not_configured" };
  try {
    const db = getOrInitDb();
    await addDoc(collection(db, "tenants", tenantDocId, "interviewResponses"), {
      ...payload,
      createdAt: serverTimestamp(),
      isTestSubmission: isTestMode === true,
      source: isLikelyExternalBrowser() ? "external_browser" : "line_client",
      respondent: {
        fullRankName: payload.answers?.["q1-0"] || "",
        position: payload.answers?.["q1-1"] || "",
      },
    });
    return { saved: true };
  } catch (e) {
    return {
      saved: false,
      error: e?.message || String(e),
      indexUrl: extractFirestoreIndexUrl(e),
    };
  }
}

function startActiveTracking(form, isDevMode) {
  if (isDevMode || !isFirebaseConfigured()) return { stop: () => {} };
  const db = getOrInitDb();
  const activeId = buildActiveSessionId();
  const ref = doc(db, "tenants", tenantDocId, "interviewActive", activeId);

  const touch = () => {
    const who = currentRespondentDraft(form);
    setDoc(
      ref,
      {
        ...who,
        lastSeenAt: serverTimestamp(),
        startedAt: serverTimestamp(),
        source: isLikelyExternalBrowser() ? "external_browser" : "line_client",
      },
      { merge: true }
    ).catch(() => {});
  };

  touch();
  const timer = setInterval(touch, 20000);
  const onInput = () => touch();
  form.addEventListener("input", onInput);

  const stop = () => {
    clearInterval(timer);
    form.removeEventListener("input", onInput);
    deleteDoc(ref).catch(() => {});
  };
  window.addEventListener("beforeunload", stop, { once: true });
  return { stop };
}

function main() {
  const isDevMode = useDevMockData();
  applySurveyDevChrome(isDevMode);

  const form = document.getElementById("survey-form");
  const loading = document.getElementById("survey-loading");
  const startCard = document.getElementById("survey-start");
  const startBtn = document.getElementById("survey-start-btn");
  const errEl = document.getElementById("survey-error");
  const errMsg = document.getElementById("survey-error-msg");
  const done = document.getElementById("survey-done");
  const doneSave = document.getElementById("survey-done-save-status");
  const externalBrowser = isLikelyExternalBrowser();

  if (externalBrowser) {
    loading.hidden = true;
    startCard.hidden = false;
  }

  const params = new URLSearchParams(location.search);
  const dataUrl = params.get("src") || "/data/interview_questionnaire.json";
  const isTestMode = params.get("test") === "1";
  let activeTracker = { stop: () => {} };

  loadSchema(dataUrl)
    .then(async (schema) => {
      loading.hidden = true;
      errEl.hidden = true;
      renderSchema(schema);
      window.__questionnaireSchema = schema;
      if (externalBrowser) {
        startBtn.disabled = false;
      } else {
        form.hidden = false;
      }
      activeTracker = startActiveTracking(form, isDevMode);

      try {
        const member = await fetchMemberProfileForPrefill(isDevMode);
        prefillInterviewFields(form, member);
      } catch (_) {
        // Keep form usable even if LIFF/Firestore prefill fails.
      }
    })
    .catch((err) => {
      loading.hidden = true;
      startCard.hidden = true;
      errEl.hidden = false;
      errMsg.textContent = err.message || String(err);
    });

  if (startBtn) {
    startBtn.disabled = true;
    startBtn.addEventListener("click", () => {
      startCard.hidden = true;
      form.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const schema = window.__questionnaireSchema;
    if (!schema) return;

    if (!form.reportValidity()) return;

    const answers = gatherAnswers(schema, form);
    const missing = validateRequired(schema, answers);
    if (missing.length) {
      errEl.hidden = false;
      errMsg.textContent = `กรุณาตอบข้อที่จำเป็นให้ครบ (ขาดรหัสคำถาม: ${missing.join(", ")})`;
      errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }
    errEl.hidden = true;

    const payload = {
      formId: schema.formId,
      submittedAt: new Date().toISOString(),
      answers,
    };

    saveResponseToFirestore(payload, isDevMode, isTestMode).then((res) => {
      if (!doneSave) return;
      if (res?.saved) {
        doneSave.textContent = isTestMode
          ? "บันทึกข้อมูลทดสอบเข้าระบบเรียบร้อย (ไม่นำไปสรุปผลหลัก)"
          : "บันทึกคำตอบเข้าระบบเรียบร้อย";
      } else if (res?.skipped) {
        doneSave.textContent = "บันทึกเฉพาะในเครื่อง (โหมดทดสอบ)";
      } else {
        if (res?.indexUrl) {
          doneSave.innerHTML = `ส่งคำตอบแล้ว แต่ระบบต้องสร้างดัชนีก่อน: <a href="${res.indexUrl}" target="_blank" rel="noopener">กดสร้างดัชนี (index)</a>`;
        } else {
          doneSave.textContent = "ส่งคำตอบแล้ว แต่ยังไม่สามารถบันทึกเข้าระบบได้";
        }
      }
    });

    console.log("questionnaire payload", payload);

    form.hidden = true;
    done.hidden = false;
    activeTracker.stop();
  });
}

main();
