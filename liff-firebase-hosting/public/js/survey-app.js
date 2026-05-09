/**
 * โหลด public/data/questionnaire.json แล้วเรนเดอร์แบบฟอร์ม (โครงคล้าย Google Forms)
 * เปลี่ยนไฟล์คำถาม: ?src=/data/อื่น.json
 */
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
  choice_grid: "grid_single",
  checkbox_grid: "grid_multiple",
};

function qType(q) {
  return TYPE_ALIASES[q.type] || q.type;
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

function attachOtherToggle(radioOrCheckboxContainer, inputName, otherInput, isRadio) {
  const inputs = radioOrCheckboxContainer.querySelectorAll(isRadio ? `input[name="${inputName}"]` : `input[name="${inputName}"]`);
  inputs.forEach((inp) => {
    inp.addEventListener("change", () => {
      const sel = radioOrCheckboxContainer.querySelector(`input[name="${inputName}"]:checked`);
      const multiChecked = [...radioOrCheckboxContainer.querySelectorAll(`input[name="${inputName}[]"]:checked`)];
      const showOther = isRadio
        ? sel?.value === OTHER_VALUE
        : radioOrCheckboxContainer.querySelector(`input[name="${inputName}[]"][value="${OTHER_VALUE}"]`)?.checked;
      otherInput.hidden = !showOther;
      if (!showOther) otherInput.value = "";
    });
  });
}

function renderChoiceOtherInput(q, inputName, wrapClass) {
  const otherLabel = q.otherLabel || "อื่นๆ โปรดระบุ:";
  const row = el("div", wrapClass || "survey-other-row");
  row.hidden = true;
  const lab = el("label", "survey-other-label small muted");
  lab.textContent = otherLabel;
  const inp = el("input", "survey-input survey-other-input", {
    type: "text",
    name: `${inputName}_other`,
    id: `${inputName}_other`,
    placeholder: q.otherPlaceholder || "",
    autocomplete: "off",
  });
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

  if (t === "single" || t === "multiple_choice") {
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
      attachOtherToggle(fs, inputName, otherRow.querySelector(".survey-other-input"), true);
    }
    return fs;
  }

  if (t === "multiple" || t === "checkboxes") {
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
      attachOtherToggle(fs, `${inputName}[]`, otherRow.querySelector(".survey-other-input"), false);
    }
    return fs;
  }

  if (t === "dropdown" || t === "dropdown_list") {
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

  if (t === "text_short" || t === "short_answer") {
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

  if (t === "text_long" || t === "paragraph") {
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

  if (t === "scale" || t === "linear_scale") {
    const row = el("div", "survey-scale");
    const minL = el("span", "survey-scale__edge small muted");
    minL.textContent = q.minLabel || String(q.min ?? 1);
    const maxL = el("span", "survey-scale__edge small muted");
    maxL.textContent = q.maxLabel || String(q.max ?? 5);
    const range = el("input", "survey-range", {
      type: "range",
      name: inputName,
      id: inputName,
      min: String(q.min ?? 1),
      max: String(q.max ?? 5),
      step: String(q.step ?? 1),
      value: String(q.default ?? q.min ?? 1),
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
    const grp = el("div", "survey-rating", { role: "radiogroup", "aria-label": q.prompt || "ให้คะแนน" });
    for (let n = 1; n <= maxStars; n += 1) {
      const sid = `${inputName}_s${n}`;
      const inp = el("input", "survey-rating__input", {
        type: "radio",
        name: inputName,
        value: String(n),
        id: sid,
      });
      if (q.required && n === 1) inp.required = true;
      const lab = el("label", "survey-rating__star", { for: sid });
      lab.textContent = "★";
      lab.title = String(n);
      grp.append(inp, lab);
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

  if (t === "grid_single" || t === "choice_grid") {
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

  if (t === "grid_multiple" || t === "checkbox_grid") {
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
    if (t === "single" || t === "multiple_choice") {
      const sel = form.querySelector(`input[name="${inputName}"]:checked`);
      if (!sel) answers[q.id] = null;
      else if (sel.value === OTHER_VALUE && q.allowOther) {
        const ot = form.querySelector(`#${CSS.escape(`${inputName}_other`)}`);
        answers[q.id] = { other: true, text: (ot?.value || "").trim() };
      } else answers[q.id] = sel.value;
    } else if (t === "multiple" || t === "checkboxes") {
      const sels = form.querySelectorAll(`input[name="${inputName}[]"]:checked`);
      const vals = [...sels].map((x) => x.value);
      const otherOn = vals.includes(OTHER_VALUE);
      const rest = vals.filter((v) => v !== OTHER_VALUE);
      if (otherOn && q.allowOther) {
        const ot = form.querySelector(`#${CSS.escape(`${inputName}_other`)}`);
        answers[q.id] = { choices: rest, other: true, otherText: (ot?.value || "").trim() };
      } else answers[q.id] = vals;
    } else if (t === "dropdown" || t === "dropdown_list") {
      const sel = form.querySelector(`select[name="${inputName}"]`);
      const v = sel?.value;
      answers[q.id] = v === "" || v == null ? null : v;
    } else if (t === "text_short" || t === "short_answer" || t === "text_long" || t === "paragraph") {
      const inp = form.querySelector(`[name="${inputName}"]`);
      answers[q.id] = inp ? inp.value.trim() : "";
    } else if (t === "scale" || t === "linear_scale") {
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
    } else if (t === "grid_single" || t === "choice_grid") {
      const obj = {};
      for (const row of q.rows || []) {
        const nm = `${inputName}_${row.id}`;
        const picked = form.querySelector(`input[name="${nm}"]:checked`);
        obj[row.id] = picked ? picked.value : null;
      }
      answers[q.id] = obj;
    } else if (t === "grid_multiple" || t === "checkbox_grid") {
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

    if (t === "single" || t === "multiple_choice") {
      if (v == null) missing.push(q.id);
      else if (typeof v === "object" && v.other && !(v.text && String(v.text).trim())) missing.push(q.id);
      continue;
    }
    if (t === "multiple" || t === "checkboxes") {
      if (v == null) missing.push(q.id);
      else if (Array.isArray(v) && v.length === 0) missing.push(q.id);
      else if (typeof v === "object" && !Array.isArray(v) && v.other && !(v.otherText && String(v.otherText).trim()))
        missing.push(q.id);
      continue;
    }
    if (t === "grid_single" || t === "choice_grid") {
      if (q.requireEachRow === false) {
        if (v == null || typeof v !== "object") missing.push(q.id);
        continue;
      }
      const rows = q.rows || [];
      const bad = rows.some((row) => !v || v[row.id] == null || v[row.id] === "");
      if (bad) missing.push(q.id);
      continue;
    }
    if (t === "grid_multiple" || t === "checkbox_grid") {
      if (q.requireEachRow === false) continue;
      const rows = q.rows || [];
      const bad = rows.some((row) => !v || !Array.isArray(v[row.id]) || v[row.id].length === 0);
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

function main() {
  showDevBanner(useDevMockData());

  const form = document.getElementById("survey-form");
  const loading = document.getElementById("survey-loading");
  const errEl = document.getElementById("survey-error");
  const errMsg = document.getElementById("survey-error-msg");
  const done = document.getElementById("survey-done");

  const params = new URLSearchParams(location.search);
  const dataUrl = params.get("src") || "/data/questionnaire.json";

  loadSchema(dataUrl)
    .then((schema) => {
      loading.hidden = true;
      errEl.hidden = true;
      renderSchema(schema);
      window.__questionnaireSchema = schema;
      form.hidden = false;
    })
    .catch((err) => {
      loading.hidden = true;
      errEl.hidden = false;
      errMsg.textContent = err.message || String(err);
    });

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

    console.log("questionnaire payload", payload);

    form.hidden = true;
    done.hidden = false;
    document.getElementById("survey-done-json").textContent = JSON.stringify(payload, null, 2);

    document.getElementById("survey-download-json").onclick = () => {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${schema.formId || "answers"}-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    };

    document.getElementById("survey-reset").onclick = () => {
      done.hidden = true;
      form.hidden = false;
      form.reset();
      document.querySelectorAll(".survey-range").forEach((r) => {
        r.dispatchEvent(new Event("input"));
      });
      document.querySelectorAll(".survey-other-row").forEach((row) => {
        row.hidden = true;
      });
    };
  });
}

main();
