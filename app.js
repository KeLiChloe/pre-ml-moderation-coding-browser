const GROUPS = { "0": "PhD students", "1": "Senior scientists", "2": "GenAI" };
const PHASES = { pre: "Pre-ML", post: "Post-ML" };
const MECHANISMS = [
  ["curvature", "Curvature"], ["interaction_based", "Interaction-based"], ["other_mechanism", "Other mechanism"],
];
const LABELS = {
  yes: "Yes", no: "No", positive: "Positive", negative: "Negative", underdetermined: "Underdetermined",
  predictor_to_mediator: "Predictor → mediator", mediator_to_outcome: "Mediator → outcome",
  predictor_to_outcome: "Predictor → outcome", alternative_structure: "Alternative structure",
  both: "Both locations", unclear: "Unclear", not_applicable: "Not applicable",
  restatement: "Restatement", redescription: "Redescription", incomplete: "Incomplete",
  already_complete: "Complete post text", merged_pre_post: "Pre/post text combined", no_change: "No-change response",
};
const state = { datasets: {}, kind: "interaction", phase: "pre", task: "racial_inequality", group: "all", search: "", discussed: "", mechanism: "", page: 0 };
const PAGE_SIZE = 8;
const el = typeof document === "undefined" ? {} : Object.fromEntries(
  ["list", "status", "group-nav", "run-meta", "eyebrow", "page-title", "search", "discussion-filter", "mechanism-filter", "previous", "next", "page-info"].map(id => [id, document.getElementById(id)])
);
function esc(text) {
  return String(text ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function label(value) { return LABELS[value] || value || "—"; }
function row(name, value) { return `<div class="meta-row"><span class="meta-q">${esc(name)}</span><span class="meta-a">${esc(label(value))}</span></div>`; }
function paragraph(title, value) { return value ? `<div class="explanation"><p class="block-label">${esc(title)}</p><p>${esc(value)}</p></div>` : ""; }
function quote(text) { return text ? `<blockquote><p class="block-label">Theory evidence</p>${esc(text)}</blockquote>` : ""; }
function hasMechanism(unit, kind) {
  return kind === "main" ? unit.mechanism_present === "yes" : MECHANISMS.some(([key]) => unit[key]?.present === "yes");
}
function unitsFor(record, kind) {
  if (kind === "main") return (record.coding.predictors || []).map(p => ({ ...p, _source: (record.predictor_sources || []).find(s => s.feature === p.feature) }));
  const unique = new Map();
  for (const pair of record.coding.pairs || []) {
    const key = JSON.stringify([...pair.features].sort());
    if (!unique.has(key)) unique.set(key, { ...pair, _slots: [] });
    unique.get(key)._slots.push(pair);
  }
  return [...unique.values()];
}
function matchesUnit(unit, filters, kind) {
  if (filters.discussed && unit.discussed !== filters.discussed) return false;
  const filter = filters.mechanism;
  if (!filter) return true;
  if (filter === "none") return unit.discussed === "yes" && !hasMechanism(unit, kind);
  if (filter === "present") return hasMechanism(unit, kind);
  if (MECHANISMS.some(([key]) => key === filter)) return unit[filter]?.present === "yes";
  return unit.no_mechanism_reason === filter && unit.discussed === "yes";
}
function visibleRecords(records, filters) {
  return records.filter(r => r.task === filters.task && (filters.group === "all" || String(r.group_code) === filters.group) && r.participant_id.toLowerCase().includes(filters.search.trim().toLowerCase()))
    .map(record => ({ record, units: unitsFor(record, filters.kind).filter(u => matchesUnit(u, filters, filters.kind)) }))
    .filter(r => r.units.length);
}
function sourceTags(unit, kind) {
  if (kind === "main") {
    if (unit._source) return [
      unit._source.user_rank != null ? `Contributor rank ${unit._source.user_rank}` : "",
      unit._source.ml_rank != null ? `ML rank ${unit._source.ml_rank}` : "",
    ].filter(Boolean).map(s => `<span class="source-tag">${esc(s)}</span>`).join("");
    return unit.rank != null ? `<span class="source-tag">Contributor rank ${esc(unit.rank)}</span>` : "";
  }
  return unit._slots.map(slot => {
    const ml = slot.source === "ml_selected" || String(slot.pair_id || "").startsWith("ML_");
    const rank = ml ? slot.ml_rank : slot.user_rank ?? slot.rank;
    return `<span class="source-tag">${ml ? "ML" : "Contributor"}${rank != null ? ` rank ${esc(rank)}` : ""} · reference sign ${esc(slot.reference_sign || "—")} · sign match ${esc(label(slot.sign_consistency))}</span>`;
  }).join("");
}
function reconstruction(rec = {}) {
  const structure = Array.isArray(rec.structure) && rec.structure.length ? `<ul class="chain">${rec.structure.map(s => `<li>${esc(typeof s === "string" ? s : JSON.stringify(s))}</li>`).join("")}</ul>` : "";
  return paragraph("Causal reconstruction", rec.summary) + structure + paragraph("Intermediate process", rec.intermediate_process);
}
function mechanismSection(key, title, obj = {}) {
  const whyOutside = key === "other_mechanism" ? paragraph("Why outside the framework", obj.outside_framework_reason) : "";
  return `<details class="mechanism-detail" ${obj.present === "yes" ? "open" : ""}>
    <summary><span>${esc(title)}</span><span class="badge ${obj.present === "yes" ? "yes" : "neutral"}">${esc(label(obj.present))}</span></summary>
    ${key === "interaction_based" && obj.present === "yes" ? row("Interaction location", obj.interaction_location) : ""}
    ${paragraph("Coding rationale", obj.coding_rationale)}${quote(obj.evidence)}${whyOutside}
  </details>`;
}
function renderUnit(unit, kind) {
  const discussed = unit.discussed === "yes";
  const title = kind === "main" ? unit.feature : unit.features.join(" × ");
  const flags = kind === "main"
    ? `<span class="badge ${discussed && unit.mechanism_present === "yes" ? "yes" : "neutral"}">${discussed ? `Mechanism: ${esc(label(unit.mechanism_present))}` : "Not discussed"}</span>`
    : MECHANISMS.map(([key, title]) => `<span class="badge ${unit[key].present === "yes" ? key : "neutral"}">${esc(title)}: ${esc(label(unit[key].present))}</span>`).join("");
  return `<article class="unit ${discussed ? "" : "undiscussed"}">
    <div class="unit-heading"><h3>${esc(title)}</h3>${kind === "interaction" ? `<span class="discussion-label">${discussed ? "Discussed" : "Not discussed"}</span>` : ""}</div>
    <div class="source-tags">${sourceTags(unit, kind)}</div><div class="badges">${flags}</div>
    ${unit.no_mechanism_reason ? row("No-mechanism reason", unit.no_mechanism_reason) : ""}
    ${discussed ? row("Theory-implied sign", unit.mechanism_implied_sign) : ""}
    ${kind === "main" && unit.causal_reconstruction.orientation ? row("Causal orientation", unit.causal_reconstruction.orientation) : ""}
    ${reconstruction(unit.causal_reconstruction)}
    ${kind === "main" ? paragraph("Coding rationale", unit.coding_rationale) + quote(unit.evidence) : MECHANISMS.map(([key, title]) => mechanismSection(key, title, unit[key])).join("")}
  </article>`;
}
function renderTheory({ record, units }) {
  const allUnits = unitsFor(record, state.kind);
  return `<section class="theory">
    <div class="theory-head"><span class="pid">${esc(record.participant_id)}</span><span class="group-pill">${esc(GROUPS[record.group_code])}</span><span class="unit-count">${units.length === allUnits.length ? units.length : `${units.length} of ${allUnits.length}`} ${state.kind === "main" ? "predictors" : "unique pairs"}</span></div>
    <div class="theory-body"><div><p class="block-label">${PHASES[state.phase]} theory text</p><p class="theory-text">${esc(record.theory_text)}</p></div>
    ${record.refinement_status ? `<details class="refinement"><summary>Text preparation: ${esc(label(record.refinement_status))}</summary><p>${esc(record.refinement_uncertainty_note || "No uncertainty note recorded.")}</p></details>` : ""}
    <div class="units">${units.map(unit => renderUnit(unit, state.kind)).join("")}</div></div></section>`;
}
function currentDataset() { return state.datasets[state.kind]?.[state.phase]; }
function writeUrl() {
  const params = new URLSearchParams();
  for (const key of ["kind", "phase", "task", "group", "search", "discussed", "mechanism"]) if (state[key]) params.set(key, state[key]);
  history.replaceState(null, "", `?${params}`);
}
function render() {
  const dataset = currentDataset();
  if (!dataset) return;
  const records = dataset.records;
  const perTask = records.filter(r => r.task === state.task);
  el["group-nav"].innerHTML = [["all", "All contributors"], ...Object.entries(GROUPS)].map(([key, title]) => `<button type="button" class="group-btn ${key === state.group ? "is-active" : ""}" data-group="${key}" aria-pressed="${key === state.group}">${esc(title)} (${key === "all" ? perTask.length : perTask.filter(r => String(r.group_code) === key).length})</button>`).join("");
  const rows = visibleRecords(records, state);
  const totalUnits = rows.reduce((n, r) => n + r.units.length, 0);
  const discussed = rows.reduce((n, r) => n + r.units.filter(u => u.discussed === "yes").length, 0);
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  state.page = Math.min(state.page, Math.max(0, pages - 1));
  const page = rows.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE);
  el.status.textContent = `${rows.length} matching theories · ${totalUnits} theory–${state.kind === "main" ? "predictor" : "pair"} units (${discussed} discussed, ${totalUnits - discussed} not discussed)${state.kind === "interaction" && state.phase === "post" ? " · pairs deduplicated within each theory" : ""}`;
  el.list.innerHTML = rows.length ? page.map(renderTheory).join("") : '<p class="empty">No units match these filters.</p>';
  el.previous.disabled = state.page === 0;
  el.next.disabled = state.page + 1 >= pages;
  el["page-info"].textContent = pages ? `Page ${state.page + 1} of ${pages} · ${page.length} theories shown` : "0 results";
  el["page-title"].textContent = state.kind === "main" ? "Main-effect mechanisms" : "Interaction mechanisms";
  el.eyebrow.textContent = `Human–AI theory building · ${PHASES[state.phase]}`;
  el["run-meta"].innerHTML = `${esc(dataset.model)} · ${esc(dataset.reasoning_effort)}<br>${records.length} theories · ${esc(dataset.coding_schema)}`;
  for (const key of ["kind", "phase", "task"]) document.querySelectorAll(`[data-${key}]`).forEach(button => {
    const active = button.dataset[key] === state[key];
    button.classList.toggle("is-active", active); button.setAttribute("aria-pressed", String(active));
  });
  writeUrl();
}
function mechanismOptions() {
  const options = [["", "All mechanism judgments"], ["present", "Any explicit mechanism"], ["none", "Discussed, no mechanism"]];
  if (state.kind === "interaction") options.push(...MECHANISMS, ["restatement", "Restatement"], ["unclear", "Unclear explanation"]);
  else options.push(["redescription", "Redescription"], ["incomplete", "Incomplete explanation"], ["unclear", "Unclear explanation"]);
  el["mechanism-filter"].innerHTML = options.map(([key, title]) => `<option value="${key}">${esc(title)}</option>`).join("");
  if (!options.some(([key]) => key === state.mechanism)) state.mechanism = "";
  el["mechanism-filter"].value = state.mechanism;
}
function bind() {
  for (const key of ["kind", "phase", "task"]) document.querySelectorAll(`[data-${key}]`).forEach(button => button.addEventListener("click", () => {
    state[key] = button.dataset[key]; state.page = 0;
    if (key === "kind") mechanismOptions();
    render();
  }));
  el["group-nav"].addEventListener("click", event => {
    const button = event.target.closest("[data-group]");
    if (button) { state.group = button.dataset.group; state.page = 0; render(); }
  });
  el.search.addEventListener("input", () => { state.search = el.search.value; state.page = 0; render(); });
  for (const [id, key] of [["discussion-filter", "discussed"], ["mechanism-filter", "mechanism"]]) el[id].addEventListener("change", () => { state[key] = el[id].value; state.page = 0; render(); });
  for (const [id, delta] of [["previous", -1], ["next", 1]]) el[id].addEventListener("click", () => { state.page += delta; render(); window.scrollTo({ top: 0, behavior: "smooth" }); });
}
async function main() {
  const params = new URLSearchParams(location.search);
  for (const key of ["kind", "phase", "task", "group", "search", "discussed", "mechanism"]) if (params.has(key)) state[key] = params.get(key);
  if (!["main", "interaction"].includes(state.kind)) state.kind = "interaction";
  if (!PHASES[state.phase]) state.phase = "pre";
  if (!["racial_inequality", "gender_inequality"].includes(state.task)) state.task = "racial_inequality";
  if (state.group !== "all" && !GROUPS[state.group]) state.group = "all";
  if (!["", "yes", "no"].includes(state.discussed)) state.discussed = "";
  el.search.value = state.search;
  el["discussion-filter"].value = state.discussed;
  mechanismOptions(); bind();
  const response = await fetch("data.json", { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load coding data (${response.status}).`);
  const data = await response.json();
  if (data.browser_schema !== "mechanism_browser_v2") throw new Error("Coding data version does not match this page. Please refresh.");
  state.datasets = data.datasets;
  for (const kind of ["interaction", "main"]) for (const phase of ["pre", "post"]) if (!state.datasets[kind]?.[phase]?.records?.length) throw new Error(`Missing ${kind} ${phase} coding data.`);
  render();
}
if (typeof document !== "undefined") main().catch(error => { el.status.textContent = `Unable to load: ${error.message}`; });
if (typeof module !== "undefined") module.exports = { esc, state, unitsFor, hasMechanism, matchesUnit, visibleRecords, renderUnit };
