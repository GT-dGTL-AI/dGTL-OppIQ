/* ============================================================
   OppIQ — Application Logic
   Single-page app. No build step, no frameworks, no live APIs.
   All "AI" behaviour is deterministic client-side keyword/state
   logic driven from the single `state` object below.
   ============================================================ */

/* ---------------- Single source of truth ---------------- */
const state = {
  opportunities: JSON.parse(JSON.stringify(OPPORTUNITIES_SEED)),
  view: "pipeline",
  managerTab: "roster",
  fetchPhase: "idle",
  fetchAddedIds: [],
  notifications: [
    { title: "PureGym — working capital facility needs attention", meta: "Needs Attention · 2h ago" },
    { title: "Titan Europe onboarding proposal sent", meta: "Manager Dashboard · 6h ago" },
    { title: "Mechatherm — export finance bond facility outstanding", meta: "10 days since last action" }
  ],
  activeOppId: null,
  previewPendingId: null,
  activeClientName: null,
  addOppReturnView: "pipeline",
  logMode: "manual",
  transcriptExtracted: null,
  reassignOppId: null,
  nextOppSeq: 3000,
  tasks: JSON.parse(JSON.stringify(TASK_SEED)),
  nextTaskSeq: 100,
  taskAssignContext: null,
  chooseDifferentOwner: false,
  expandedTasks: [],
  clientSearchQuery: "",
  clientDocOpen: null
};

let fetchTimers = [];

/* ---------------- Utilities ---------------- */
function fmtGBP(n) {
  const abs = Math.abs(n);
  if (abs >= 1000000) return "£" + (n / 1000000).toFixed(abs % 1000000 === 0 ? 0 : 1) + "m";
  if (abs >= 1000) return "£" + Math.round(n / 1000) + "k";
  return "£" + n.toLocaleString("en-GB");
}
function fmtGBPFull(n) { return "£" + Math.round(n).toLocaleString("en-GB"); }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function uid() { state.nextOppSeq += 1; return "OPP-" + state.nextOppSeq; }
function fmtDate(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function todayMinus(days) {
  const d = new Date(TODAY);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}
function todayPlus(days) {
  const d = new Date(TODAY);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ---------------- Task management (My Tasks) ---------------- */
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function fmtDueDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  const diffDays = Math.round((d - TODAY) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";
  if (diffDays > 1 && diffDays <= 6) return WEEKDAY_NAMES[d.getDay()];
  if (diffDays < 0) return fmtDate(dateStr) + " (overdue)";
  return fmtDate(dateStr);
}
function suggestDueDate(priority) {
  if (priority === "High") return todayPlus(1);
  if (priority === "Medium") return todayPlus(3);
  return todayPlus(5);
}
function taskUid() { state.nextTaskSeq += 1; return "TASK-" + state.nextTaskSeq; }

function myOpenTasks() {
  return state.tasks.filter(t => t.owner === CURRENT_USER.id && t.status !== "Dismissed" && t.status !== "Completed")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

function taskAlreadyExists(title, clientName, owner) {
  return state.tasks.some(t => t.title === title && t.clientName === clientName && t.owner === owner && t.status !== "Dismissed");
}
/* Regardless of who it went to — so the originating card always reflects
   the real outcome, whether it was kept ("Add to My Tasks") or handed off
   ("Assign to Relationship Manager"). */
function findTaskFor(title, clientName) {
  return state.tasks.find(t => t.title === title && t.clientName === clientName && t.status !== "Dismissed") || null;
}

/* Real, computed justification for a recommended owner — tenure, current
   load for this client, sector strength, and team workload — never a
   fabricated testimonial. */
function recommendOwnerReasoning(clientName) {
  const client = clientByName(clientName);
  const ownerId = client ? client.rm : CURRENT_USER.id;
  const reasons = [];
  reasons.push(`Existing relationship owner — ${client ? client.tenureYears : 1} year${client && client.tenureYears === 1 ? "" : "s"} tenure`);
  const ownerClientOpps = state.opportunities.filter(o => o.clientName === clientName && o.rm === ownerId);
  if (ownerClientOpps.length) reasons.push(`Currently manages ${ownerClientOpps.length} opportunit${ownerClientOpps.length === 1 ? "y" : "ies"} for this client`);
  const ownerOpps = state.opportunities.filter(o => o.rm === ownerId && isIncludedInTotals(o));
  const teamAvg = TEAM.length ? state.opportunities.filter(isIncludedInTotals).length / TEAM.length : 0;
  if (ownerOpps.length <= teamAvg) reasons.push("Workload at or below team average — has capacity for this");
  const sectorOpps = state.opportunities.filter(o => o.sector === (client ? client.sector : "") && isIncludedInTotals(o));
  const sectorValue = sectorOpps.reduce((s, o) => s + o.value, 0);
  const topSectorValue = Math.max(0, ...SECTORS.map(s => state.opportunities.filter(o => o.sector === s && isIncludedInTotals(o)).reduce((sum, o) => sum + o.value, 0)));
  if (sectorValue === topSectorValue && sectorValue > 0) reasons.push(`Strongest-performing sector in the book (${client ? client.sector : ""})`);
  const confidencePct = Math.min(97, 78 + reasons.length * 6);
  return { ownerId, reasons, confidencePct };
}

function addToMyTasks({ title, clientName, priority, source, linkedOppId }) {
  if (taskAlreadyExists(title, clientName, CURRENT_USER.id)) { toast("Already on your task list."); return; }
  const task = {
    id: taskUid(), title, clientName, priority: priority || "Medium",
    owner: CURRENT_USER.id, dueDate: suggestDueDate(priority || "Medium"),
    status: "Open", source: source || "dGTL Pulse Recommendation", linkedOppId: linkedOppId || null
  };
  state.tasks.push(task);
  toastRich(["✓ Added to My Tasks", title, `Client: ${clientName}`, `Priority: ${task.priority}`]);
  renderAll();
}

function setTaskStatus(id, status) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  t.status = status;
  toast(`${t.title} marked ${status}.`);
  renderAll();
}

function openAssignModal(ctx) {
  state.taskAssignContext = ctx;
  state.chooseDifferentOwner = false;
  document.getElementById("taskAssignBackdrop").classList.add("open");
  renderAssignModal();
}
function closeAssignModal() {
  document.getElementById("taskAssignBackdrop").classList.remove("open");
  state.taskAssignContext = null;
  state.chooseDifferentOwner = false;
}

function renderAssignModal() {
  const ctx = state.taskAssignContext;
  if (!ctx) return;
  const modal = document.getElementById("taskAssignModal");
  const rec = recommendOwnerReasoning(ctx.clientName);
  const owner = TEAM.find(t => t.id === rec.ownerId);

  modal.innerHTML = `
    <div class="modal__header">
      <div><div class="modal__title">${escapeHtml(ctx.title)}</div><div class="modal__subtitle">${escapeHtml(ctx.clientName)}${ctx.reason ? " · " + escapeHtml(ctx.reason) : ""}</div></div>
      <button class="modal__close" data-action="close-task-assign">✕</button>
    </div>
    <div class="modal__body">
      ${!state.chooseDifferentOwner ? `
        <div class="detail-block">
          <div class="detail-block__title">Recommended Owner</div>
          <div class="briefing-note"><strong>${escapeHtml(owner ? owner.name : "Unassigned")}</strong></div>
        </div>
        <div class="detail-block">
          <div class="detail-block__title">Why Recommended</div>
          <div class="ai-suggestions">
            ${rec.reasons.map(r => `<div class="ai-suggestion"><div class="ai-suggestion__text">${escapeHtml(r)}</div></div>`).join("")}
          </div>
        </div>
        <div class="detail-block">
          <div class="detail-block__title">Confidence</div>
          <div class="briefing-note"><span class="badge badge--confidence-high">${rec.confidencePct}%</span></div>
        </div>
      ` : `
        <div class="form-group">
          <label class="form-label">Choose a Relationship Manager</label>
          <input class="form-input" id="ownerSearchInput" placeholder="Search by name..." />
        </div>
        <div id="ownerSearchResults">
          ${TEAM.map(t => `<div class="search-result-item clickable" data-action="select-owner-override" data-id="${t.id}"><div class="search-result-item__title">${escapeHtml(t.name)}</div><div class="search-result-item__meta">${escapeHtml(t.role)}</div></div>`).join("")}
        </div>
      `}
    </div>
    <div class="modal__footer">
      ${state.chooseDifferentOwner
        ? `<button class="btn" data-action="cancel-choose-owner">Back</button>`
        : `<button class="btn" data-action="choose-different-owner">Choose Different Owner</button><button class="btn btn--primary" data-action="confirm-assign" data-id="${rec.ownerId}">Assign</button>`
      }
    </div>
  `;

  if (state.chooseDifferentOwner) {
    document.getElementById("ownerSearchInput").addEventListener("input", e => {
      const q = e.target.value.toLowerCase();
      document.getElementById("ownerSearchResults").innerHTML = TEAM.filter(t => t.name.toLowerCase().includes(q)).map(t => `<div class="search-result-item clickable" data-action="select-owner-override" data-id="${t.id}"><div class="search-result-item__title">${escapeHtml(t.name)}</div><div class="search-result-item__meta">${escapeHtml(t.role)}</div></div>`).join("") || `<div class="search-empty">No match.</div>`;
    });
  }
}

function confirmAssign(ownerId) {
  const ctx = state.taskAssignContext;
  if (!ctx) return;
  const owner = TEAM.find(t => t.id === ownerId);
  const task = {
    id: taskUid(), title: ctx.title, clientName: ctx.clientName, priority: ctx.priority || "Medium",
    owner: ownerId, dueDate: suggestDueDate(ctx.priority || "Medium"),
    status: "Open", source: ctx.source || "dGTL Pulse Recommendation", linkedOppId: ctx.linkedOppId || null
  };
  state.tasks.push(task);
  toastRich(["✓ Assigned", ctx.title, `Client: ${ctx.clientName}`, `Owner: ${owner ? owner.name : ownerId}`]);
  closeAssignModal();
  renderAll();
}

function openTasksDrawer() {
  document.getElementById("tasksDrawerBackdrop").classList.add("open");
  renderTasksDrawer();
}
function closeTasksDrawer() {
  document.getElementById("tasksDrawerBackdrop").classList.remove("open");
}
function toggleTaskDetail(id) {
  const idx = state.expandedTasks.indexOf(id);
  if (idx >= 0) state.expandedTasks.splice(idx, 1); else state.expandedTasks.push(id);
  renderTasksDrawer();
}

function renderTasksDrawer() {
  const body = document.getElementById("tasksDrawerBody");
  if (!body) return;
  const tasks = myOpenTasks();
  body.innerHTML = tasks.length ? tasks.map(t => {
    const expanded = state.expandedTasks.includes(t.id);
    return `
    <div class="task-accordion ${expanded ? "open" : ""}">
      <div class="task-accordion__header" data-action="toggle-task-detail" data-id="${t.id}">
        <div>
          <div class="task-accordion__title">${escapeHtml(t.title)}</div>
          <div class="task-accordion__meta">${escapeHtml(t.clientName)} · ${fmtDueDate(t.dueDate)}</div>
        </div>
        <div class="flex-between gap-8">
          <span class="badge ${confidenceBadgeClass(t.priority)}">${t.priority}</span>
          <span class="task-accordion__chevron">▾</span>
        </div>
      </div>
      <div class="task-accordion__body ${expanded ? "" : "hidden"}">
        <div class="task-accordion__row"><span>Task Title</span><span>${escapeHtml(t.title)}</span></div>
        <div class="task-accordion__row"><span>Client</span><span>${escapeHtml(t.clientName)}</span></div>
        <div class="task-accordion__row"><span>Priority</span><span>${t.priority}</span></div>
        <div class="task-accordion__row"><span>Owner</span><span>${escapeHtml(rmName(t.owner))}${t.owner === CURRENT_USER.id ? " (you)" : ""}</span></div>
        <div class="task-accordion__row"><span>Due Date</span><span>${fmtDueDate(t.dueDate)}</span></div>
        <div class="task-accordion__row"><span>Status</span><span>${escapeHtml(t.status)}</span></div>
        <div class="task-accordion__row"><span>Source</span><span>${escapeHtml(t.source)}</span></div>
        <div class="actions-grid mt-8">
          ${t.linkedOppId ? `<button class="btn btn--sm" data-action="open-opp" data-id="${t.linkedOppId}">Open Opportunity</button>` : ""}
          <button class="btn btn--sm" data-action="task-status" data-id="${t.id}" data-status="In Progress">In Progress</button>
          <button class="btn btn--sm" data-action="task-status" data-id="${t.id}" data-status="Completed">✓ Complete</button>
          <button class="btn btn--sm btn--ghost" data-action="task-status" data-id="${t.id}" data-status="Dismissed">Dismiss</button>
        </div>
      </div>
    </div>
  `;
  }).join("") : `<div class="table-empty">No open tasks. dGTL Pulse will add recommendations here.</div>`;
}

function updateTaskBadge() {
  const badge = document.getElementById("taskBadgeCount");
  if (!badge) return;
  const count = myOpenTasks().length;
  badge.textContent = count;
  badge.setAttribute("data-zero", count === 0 ? "true" : "false");
}

function toast(msg) {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = "toast toast--info";
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}
function toastRich(lines) {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = "toast toast--info";
  el.innerHTML = lines.map((l, i) => `<div${i === 0 ? ' style="font-weight:700;margin-bottom:3px;"' : ''}>${escapeHtml(l)}</div>`).join("");
  container.appendChild(el);
  setTimeout(() => el.remove(), 5200);
}

/* ---------------- Computed opportunity fields ---------------- */
function stageThreshold(stage) { return STAGE_THRESHOLDS[stage] || 14; }
function computeStatus(opp) {
  if (opp.disposition === "closed-lost") return "Closed - Not Progressing";
  if (opp.disposition === "parked") return "Parked";
  const threshold = stageThreshold(opp.stage);
  const age = opp.daysSinceAction;
  if (age > threshold * 2) return "Cold";
  if (age > threshold) return "Needs Attention";
  return "Active";
}
function statusBadgeClass(status) {
  return {
    "Active": "badge--active",
    "Needs Attention": "badge--attention",
    "Cold": "badge--cold",
    "Parked": "badge--parked",
    "Closed - Not Progressing": "badge--closed"
  }[status] || "badge--cold";
}
function confidenceBadgeClass(c) {
  return { High: "badge--confidence-high", Medium: "badge--confidence-medium", Low: "badge--confidence-low" }[c];
}
function weightedValue(opp) { return opp.value * (CONFIDENCE_PROBABILITY[opp.confidence] || 0); }
function isIncludedInTotals(opp) {
  const s = computeStatus(opp);
  return s === "Active" || s === "Needs Attention";
}

function myOpportunities() { return state.opportunities.filter(o => o.rm === CURRENT_USER.id); }
function teamOpportunities() { return state.opportunities.filter(o => TEAM.some(t => t.id === o.rm)); }
function oppById(id) { return state.opportunities.find(o => o.id === id); }

/* ---------------- Render engine ---------------- */
function renderAll() {
  updateNavBadges();
  const v = state.view;
  if (v === "pipeline") renderPipeline();
  else if (v === "manager") renderManager();
  else if (v === "coverage") renderCoverage();
  else if (v === "clients") renderClientList();
  else if (v === "client") renderClientWorkspace();
  renderNotifications();
  renderTasksDrawer();
  updateTaskBadge();
  if (state.activeOppId || state.previewPendingId) renderOppModal();
  if (state.taskAssignContext) renderAssignModal();
}

function updateNavBadges() {
  const mine = myOpportunities().filter(isIncludedInTotals);
  document.getElementById("badgeMyPipeline").textContent = mine.length;
  const esc = teamOpportunities().filter(o => o.escalated && computeStatus(o) !== "Closed - Not Progressing");
  const escBadge = document.getElementById("badgeEscalations");
  escBadge.textContent = esc.length;
  escBadge.setAttribute("data-zero", esc.length === 0 ? "true" : "false");
}

/* ---------------- Browser back/forward support ---------------- */
/* Every view change is reflected in location.hash, so the browser's own
   back/forward buttons move between views (and back into a Client
   Workspace) exactly like any other page — no extra "in-app" history. */
function hashForView(view) {
  if (view === "client") return "#/client/" + encodeURIComponent(state.activeClientName || "");
  return "#/" + view;
}

function setView(view, pushHash) {
  state.view = view;
  const navMatch = view === "client" ? "clients" : view;
  document.querySelectorAll(".nav-item").forEach(el => el.classList.toggle("active", el.dataset.view === navMatch));
  document.querySelectorAll(".view").forEach(el => el.classList.remove("active"));
  const titles = {
    pipeline: "Pipeline", manager: "Manager Dashboard",
    coverage: "Coverage Intelligence", clients: "Clients"
  };
  document.getElementById("topbarBreadcrumb").textContent = view === "client" ? (state.activeClientName || "Client") : (titles[view] || "OppIQ");
  if (pushHash !== false) {
    const h = hashForView(view);
    if (location.hash !== h) location.hash = h;
  }
  renderAll();
}

function applyRouteFromHash() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const view = parts[0] || "pipeline";
  if (view === "client") {
    state.activeClientName = decodeURIComponent(parts[1] || "");
    setView("client", false);
  } else if (["pipeline", "manager", "coverage", "clients"].includes(view)) {
    setView(view, false);
  } else {
    setView("pipeline", false);
  }
}

function openClientWorkspace(clientName) {
  state.activeClientName = clientName;
  state.clientDocOpen = null;
  setView("client");
}

/* ============================================================
   CLIENTS — relationship-centric client list
   Completely separate from the Pipeline: this manages relationships,
   the Pipeline manages opportunities.
   ============================================================ */
function renderClientList() {
  const content = document.getElementById("content");
  let el = document.getElementById("view-clients");
  if (!el) { el = document.createElement("div"); el.id = "view-clients"; el.className = "view"; content.appendChild(el); }
  el.classList.add("active");

  const rows = CLIENTS.map(c => {
    const opps = state.opportunities.filter(o => o.clientName === c.name);
    const active = opps.filter(isIncludedInTotals);
    return { client: c, activeCount: active.length, health: clientRelationshipHealth(opps) };
  }).sort((a, b) => b.activeCount - a.activeCount || a.client.name.localeCompare(b.client.name));

  el.innerHTML = `
    <div class="view-header">
      <div class="view-header__title">Clients</div>
      <div class="view-header__sub">${CLIENTS.length} client relationships. Open a client for the full 360° view before your next meeting.</div>
    </div>
    <div class="form-group" style="max-width:360px;">
      <input class="form-input" id="clientSearchInput" placeholder="Search by client, sector or relationship manager" autocomplete="off" />
    </div>
    <div class="table-wrap mt-8">
      <table class="data-table" id="clientListTable">
        <thead><tr><th>Client Name</th><th>Sector</th><th>Relationship Manager</th><th>Active Opportunities</th><th>Relationship Health</th></tr></thead>
        <tbody>
          ${rows.map(r => `<tr class="clickable" data-action="open-client" data-client="${escapeHtml(r.client.name)}" data-search="${escapeHtml((r.client.name + " " + r.client.sector + " " + rmName(r.client.rm)).toLowerCase())}">
            <td>${escapeHtml(r.client.name)}</td>
            <td>${escapeHtml(r.client.sector)}</td>
            <td>${escapeHtml(rmName(r.client.rm))}</td>
            <td>${r.activeCount}</td>
            <td><span class="badge ${healthBadgeClass(r.health)}">${r.health}</span></td>
          </tr>`).join("")}
        </tbody>
      </table>
    </div>
  `;

  const input = document.getElementById("clientSearchInput");
  input.value = state.clientSearchQuery || "";
  const applyFilter = () => {
    const q = input.value.trim().toLowerCase();
    document.querySelectorAll("#clientListTable tbody tr").forEach(tr => {
      tr.style.display = (!q || tr.dataset.search.includes(q)) ? "" : "none";
    });
  };
  input.addEventListener("input", () => { state.clientSearchQuery = input.value; applyFilter(); });
  applyFilter();
}

/* ============================================================
   MY PIPELINE
   ============================================================ */
function renderPipeline() {
  const content = document.getElementById("content");
  let el = document.getElementById("view-pipeline");
  if (!el) {
    el = document.createElement("div");
    el.id = "view-pipeline";
    el.className = "view";
    content.appendChild(el);
  }
  el.classList.add("active");

  const all = myOpportunities();
  const active = all.filter(isIncludedInTotals).sort((a, b) => b.createdDate.localeCompare(a.createdDate));
  const coldList = all.filter(o => computeStatus(o) === "Cold");
  const parkedList = all.filter(o => computeStatus(o) === "Parked");

  el.innerHTML = `
    <div class="view-header">
      <div class="view-header__row">
        <div>
          <div class="view-header__title">Your book, ${escapeHtml(CURRENT_USER.name)}</div>
          <div class="view-header__sub">${active.length} active opportunit${active.length === 1 ? "y" : "ies"}. See it, open it, understand why, act.</div>
        </div>
        <div class="gap-8" style="display:flex;gap:8px;align-items:center;">
          <button class="btn" data-action="open-fetch">⟳ Fetch Opportunities</button>
          <button class="btn btn--primary" data-action="open-add-opp" data-return="pipeline">+ Add Opportunity</button>
        </div>
      </div>
    </div>

    <div class="section">
      ${renderFlatOppTable(active)}
    </div>

    <div class="section">
      <div class="collapsible" id="coldCollapsible">
        <button class="collapsible__toggle" data-action="toggle-collapse" data-target="coldCollapsible">
          <span>Cold Pipeline (${coldList.length}) &amp; Parked (${parkedList.length})</span>
          <span class="collapsible__chevron">▾</span>
        </button>
        <div class="collapsible__body hidden">
          ${renderColdSection(coldList, parkedList)}
        </div>
      </div>
    </div>
  `;
}

/* Opportunity-centric table — every row is one opportunity. A client with
   three opportunities shows three rows; nothing is grouped or merged. */
function renderFlatOppTable(list) {
  if (!list.length) return `<div class="table-empty">No active opportunities yet — try Fetch Opportunities.</div>`;
  return `<div class="table-wrap"><table class="data-table">
    <thead><tr><th>Opportunity</th><th>Client</th><th>Sector</th><th>Relationship Manager</th><th>Priority</th><th>Stage</th><th>Created</th><th>Status</th><th></th></tr></thead>
    <tbody>
      ${list.map(o => {
        const status = computeStatus(o);
        return `<tr class="clickable" data-action="open-opp" data-id="${o.id}">
          <td>${escapeHtml(o.opportunityType)}</td>
          <td>${escapeHtml(o.clientName)}</td>
          <td>${escapeHtml(o.sector)}</td>
          <td>${escapeHtml(rmName(o.rm))}</td>
          <td><span class="badge ${confidenceBadgeClass(o.confidence)}">${o.confidence}</span></td>
          <td>${escapeHtml(o.stage)}</td>
          <td>${fmtDate(o.createdDate)}</td>
          <td><span class="badge ${statusBadgeClass(status)}">${status}</span></td>
          <td><button class="btn btn--sm" data-action="open-opp" data-id="${o.id}">View</button></td>
        </tr>`;
      }).join("")}
    </tbody>
  </table></div>`;
}

/* ---------------- Client grouping helpers (Coverage Intelligence, Client Workspace) ---------------- */
function groupOpportunitiesByClient(list) {
  const map = new Map();
  list.forEach(o => {
    if (!map.has(o.clientName)) map.set(o.clientName, []);
    map.get(o.clientName).push(o);
  });
  return Array.from(map.entries()).map(([clientName, opps]) => ({ clientName, opps }));
}

function clientRelationshipHealth(opps) {
  if (opps.some(o => computeStatus(o) === "Cold")) return "At Risk";
  if (opps.some(o => computeStatus(o) === "Needs Attention")) return "Needs Attention";
  return "Healthy";
}
function healthBadgeClass(health) {
  return { "Healthy": "badge--active", "Needs Attention": "badge--attention", "At Risk": "badge--cold" }[health] || "badge--parked";
}
function renderColdSection(coldList, parkedList) {
  const block = (list, label) => `
    <div class="mb-8"><strong class="small">${label} (${list.length})</strong></div>
    ${!list.length ? `<div class="table-empty">None.</div>` : `<div class="table-wrap mb-8"><table class="data-table">
      <thead><tr><th>Client</th><th>Stage</th><th>Value</th><th>Days</th><th>Disposition</th></tr></thead>
      <tbody>
        ${list.map(o => `<tr>
          <td class="clickable" data-action="open-opp" data-id="${o.id}">${escapeHtml(o.clientName)}</td>
          <td>${escapeHtml(o.stage)}</td>
          <td>${fmtGBP(o.value)}</td>
          <td>${o.daysSinceAction}d</td>
          <td>
            <div class="actions-grid">
              <button class="btn btn--sm" data-action="disposition" data-id="${o.id}" data-disposition="re-engage">Re-engage</button>
              <button class="btn btn--sm" data-action="disposition" data-id="${o.id}" data-disposition="park">Park</button>
              <button class="btn btn--sm btn--danger" data-action="disposition" data-id="${o.id}" data-disposition="close">Close — Not Progressing</button>
            </div>
          </td>
        </tr>`).join("")}
      </tbody>
    </table></div>`}
  `;
  return block(coldList, "Cold") + block(parkedList, "Parked");
}

/* ============================================================
   MANAGER VIEW
   ============================================================ */
function renderManager() {
  const content = document.getElementById("content");
  let el = document.getElementById("view-manager");
  if (!el) { el = document.createElement("div"); el.id = "view-manager"; el.className = "view view-compact"; content.appendChild(el); }
  el.classList.add("active");

  const team = teamOpportunities();
  const totalsSet = team.filter(isIncludedInTotals);
  const escalations = team.filter(o => o.escalated && computeStatus(o) !== "Closed - Not Progressing");

  const portfolioValue = totalsSet.reduce((s, o) => s + o.value, 0);
  const weightedPipeline = totalsSet.reduce((s, o) => s + weightedValue(o), 0);
  const addedThisWeek = team.filter(o => {
    const days = Math.round((TODAY - new Date(o.createdDate + "T00:00:00")) / 86400000);
    return days <= 7;
  }).length;

  const stageCounts = STAGES.map(stage => ({
    stage, count: totalsSet.filter(o => o.stage === stage).length
  }));

  // Portfolio Health — per-client relationship health across the whole team book.
  const clientHealth = CLIENTS.map(c => clientRelationshipHealth(team.filter(o => o.clientName === c.name)));
  const healthyCount = clientHealth.filter(h => h === "Healthy").length;
  const attentionCount = clientHealth.filter(h => h === "Needs Attention").length;
  const atRiskCount = clientHealth.filter(h => h === "At Risk").length;
  const clientsWithActive = CLIENTS.filter(c => team.some(o => o.clientName === c.name && isIncludedInTotals(o))).length;
  const pipelineCoveragePct = CLIENTS.length ? Math.round((clientsWithActive / CLIENTS.length) * 100) : 0;

  // Team Performance.
  const roster = TEAM.map(rm => {
    const rmOpps = team.filter(o => o.rm === rm.id);
    const active = rmOpps.filter(isIncludedInTotals);
    return {
      rm,
      portfolioCount: CLIENTS.filter(c => c.rm === rm.id).length,
      activeCount: active.length,
      value: active.reduce((s, o) => s + o.value, 0),
      health: clientRelationshipHealth(rmOpps)
    };
  });

  // Executive Alerts — every alert opens the linked opportunity.
  const alerts = [];
  totalsSet.filter(o => o.stage === "Identified" && o.value >= 5000000).forEach(o =>
    alerts.push({ type: "High Value", clientName: o.clientName, text: `${o.opportunityType} awaiting review (${fmtGBP(o.value)})`, oppId: o.id }));
  totalsSet.filter(o => o.daysSinceAction >= 60).forEach(o =>
    alerts.push({ type: "Inactive", clientName: o.clientName, text: `No activity for ${o.daysSinceAction} days`, oppId: o.id }));
  escalations.forEach(o =>
    alerts.push({ type: "Escalation", clientName: o.clientName, text: o.escalationNote || "Needs senior sponsorship", oppId: o.id }));
  totalsSet.filter(o => computeStatus(o) === "Needs Attention").forEach(o =>
    alerts.push({ type: "Overdue", clientName: o.clientName, text: `Overdue for action (${o.daysSinceAction}d since last action)`, oppId: o.id }));

  el.innerHTML = `
    <div class="view-header">
      <div class="view-header__title">How is my business performing?</div>
      <div class="view-header__sub">Scoped to the ${TEAM.length} relationship managers you directly oversee.</div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-tile"><div class="kpi-tile__label">Portfolio Value</div><div class="kpi-tile__value">${fmtGBP(portfolioValue)}</div></div>
      <div class="kpi-tile"><div class="kpi-tile__label">Active Opportunities</div><div class="kpi-tile__value">${totalsSet.length}</div></div>
      <div class="kpi-tile"><div class="kpi-tile__label">Weighted Pipeline</div><div class="kpi-tile__value">${fmtGBP(weightedPipeline)}</div></div>
      <div class="kpi-tile"><div class="kpi-tile__label">Relationship Managers</div><div class="kpi-tile__value">${TEAM.length}</div></div>
      <div class="kpi-tile"><div class="kpi-tile__label">Added This Week</div><div class="kpi-tile__value">${addedThisWeek}</div></div>
      <div class="kpi-tile"><div class="kpi-tile__label">Open Escalations</div><div class="kpi-tile__value">${escalations.length}</div></div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Portfolio Health</div></div>
      <div class="kpi-strip">
        <div class="kpi-tile"><div class="kpi-tile__label">Healthy Relationships</div><div class="kpi-tile__value">${healthyCount}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Needs Attention</div><div class="kpi-tile__value">${attentionCount}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">At Risk</div><div class="kpi-tile__value">${atRiskCount}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Pipeline Coverage</div><div class="kpi-tile__value">${pipelineCoveragePct}%</div></div>
      </div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Team Performance</div></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>RM</th><th>Portfolio</th><th>Active Opportunities</th><th>Pipeline Value</th><th>Portfolio Health</th></tr></thead>
        <tbody>
          ${roster.map(r => `<tr>
            <td>${escapeHtml(r.rm.name)}</td>
            <td>${r.portfolioCount}</td>
            <td>${r.activeCount}</td>
            <td>${fmtGBP(r.value)}</td>
            <td><span class="badge ${healthBadgeClass(r.health)}">${r.health}</span></td>
          </tr>`).join("")}
        </tbody>
      </table></div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Pipeline Summary</div></div>
      <div class="stage-summary-strip">
        ${stageCounts.map(s => `<div class="stage-summary-item"><span class="stage-summary-item__count">${s.count}</span><span class="stage-summary-item__label">${escapeHtml(s.stage)}</span></div>`).join("")}
      </div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Executive Alerts</div><div class="section__note">${alerts.length} flagged</div></div>
      ${!alerts.length ? `<div class="table-empty">No alerts right now.</div>` : `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Type</th><th>Client</th><th>Detail</th></tr></thead>
        <tbody>
          ${alerts.map(a => `<tr class="clickable" data-action="open-opp" data-id="${a.oppId}">
            <td><span class="badge badge--attention">${escapeHtml(a.type)}</span></td>
            <td>${escapeHtml(a.clientName)}</td>
            <td>${escapeHtml(a.text)}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>`}
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Manager Actions</div></div>
      ${!MANAGER_EXECUTIVE_PRIORITIES.length ? `<div class="table-empty">No actions pending.</div>` : `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Action</th><th>Client</th><th></th></tr></thead>
        <tbody>
          ${MANAGER_EXECUTIVE_PRIORITIES.map(p => `<tr>
            <td>${escapeHtml(p.title)}</td>
            <td>${escapeHtml(p.clientName)}</td>
            <td>${p.linkedOppId ? `<button class="btn btn--sm" data-action="open-opp" data-id="${p.linkedOppId}">Open Opportunity</button>` : ""}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>`}
    </div>
  `;
}

/* ============================================================
   FETCH OPPORTUNITIES — dGTL Core agent workflow
   "AI recommends, Relationship Managers decide." Fetching never writes to
   the Pipeline directly — it opens a review workspace. An opportunity only
   becomes real (pushed into state.opportunities) when the RM clicks
   "Add to Pipeline" below, appended under its existing client — the
   Pipeline can never end up with a duplicate client row.
   ============================================================ */
function clearFetchTimers() { fetchTimers.forEach(t => clearTimeout(t)); fetchTimers = []; }

function pendingAlreadyAdded(pending) { return state.fetchAddedIds.includes(pending.id); }

function openFetchModal() {
  clearFetchTimers();
  state.fetchPhase = "processing";
  const backdrop = document.getElementById("fetchBackdrop");
  backdrop.classList.add("open");
  renderFetchModal(0);

  const stepMs = 380;
  FETCH_STEPS.forEach((label, i) => {
    fetchTimers.push(setTimeout(() => renderFetchModal(i), i * stepMs));
  });
  fetchTimers.push(setTimeout(() => {
    completeFetchRun();
    state.fetchPhase = "review";
    renderFetchModal(FETCH_STEPS.length);
  }, FETCH_STEPS.length * stepMs + 300));
}

function requestCloseFetchModal() {
  const unadded = PENDING_OPPORTUNITIES.filter(p => !pendingAlreadyAdded(p));
  if (state.fetchPhase === "review" && unadded.length) {
    state.fetchPhase = "confirm-close";
    renderFetchModal();
  } else {
    finishCloseFetchModal();
  }
}
function finishCloseFetchModal() {
  clearFetchTimers();
  state.fetchPhase = "idle";
  document.getElementById("fetchBackdrop").classList.remove("open");
}
function continueReviewing() {
  state.fetchPhase = "review";
  renderFetchModal();
}
function discardAndCloseFetch() {
  const discarded = PENDING_OPPORTUNITIES.filter(p => !pendingAlreadyAdded(p)).length;
  finishCloseFetchModal();
  toastRich(["Fetch session closed.", `${discarded} opportunit${discarded === 1 ? "y was" : "ies were"} discarded.`, "You can fetch new opportunities at any time."]);
}

function completeFetchRun() {
  updateNavBadges();
}

function renderFetchModal(doneSteps) {
  const modal = document.getElementById("fetchModal");
  const phase = state.fetchPhase;
  const processing = phase === "processing";
  const pct = processing ? Math.round(((doneSteps || 0) / FETCH_STEPS.length) * 100) : 100;

  if (phase === "confirm-close") {
    const unadded = PENDING_OPPORTUNITIES.filter(p => !pendingAlreadyAdded(p));
    modal.innerHTML = `
      <div class="modal__header">
        <div><div class="modal__title">Discard Remaining Opportunities?</div></div>
        <button class="modal__close" data-action="close-fetch">✕</button>
      </div>
      <div class="modal__body">
        <p class="briefing-note">You still have ${unadded.length} opportunit${unadded.length === 1 ? "y" : "ies"} that ${unadded.length === 1 ? "has" : "have"} not been added to your Pipeline.</p>
      </div>
      <div class="modal__footer">
        <button class="btn" data-action="continue-reviewing">Continue Reviewing</button>
        <button class="btn btn--danger" data-action="discard-close-fetch">Discard &amp; Close</button>
      </div>
    `;
    return;
  }

  modal.innerHTML = `
    <div class="modal__header">
      <div>
        <div class="modal__title">Fetch Opportunities</div>
        <div class="modal__subtitle">dGTL Core orchestrating specialist AI agents across public business information</div>
      </div>
      <button class="modal__close" data-action="close-fetch">✕</button>
    </div>
    <div class="modal__body">
      <div class="fetch-intro">${processing ? "Agents are scanning public business information — this stays on your device, nothing is sent anywhere." : `${FETCH_SUMMARY_HEADLINE}. AI recommends — you decide what enters the Pipeline. No raw source documents are shown.`}</div>
      <div class="fetch-progress">
        <div class="fetch-progress__bar"><div class="fetch-progress__fill" style="width:${pct}%"></div></div>
        <div class="fetch-progress__label"><span>${processing ? ((doneSteps || 0) > 0 ? `Processed ${escapeHtml(FETCH_CONNECTIONS[doneSteps - 1].name)}` : "Connecting…") : "Complete"}</span><span>${pct}%</span></div>
      </div>
      <div id="fetchSteps">
        ${renderConnectionCards(doneSteps || 0, processing)}
      </div>
      ${!processing ? renderReviewWorkspace() : ""}
    </div>
  `;
}

function renderConnectionCards(doneSteps, processing) {
  return `<div class="connection-grid">
    ${FETCH_CONNECTIONS.map((c, i) => {
      const found = PENDING_OPPORTUNITIES.filter(p => p.sourceCategory === c.sourceCategory).length;
      const connected = doneSteps > i || !processing;
      const connecting = processing && doneSteps === i;
      let cls = "connection-card";
      let status = `<span class="connection-card__dot connection-card__dot--pending"></span>Connecting…`;
      if (connected) {
        if (found > 0) {
          cls += " connection-card--found";
          status = `<span class="connection-card__dot connection-card__dot--found"></span>Found ${found} opportunit${found === 1 ? "y" : "ies"}`;
        } else {
          status = `<span class="connection-card__dot connection-card__dot--none"></span>Up to date`;
        }
      } else if (connecting) {
        cls += " connection-card--connecting";
      } else {
        cls += " connection-card--waiting";
      }
      return `<div class="${cls}">
        <div class="connection-card__category">${escapeHtml(c.category)}</div>
        <div class="connection-card__name">${escapeHtml(c.name)}</div>
        <div class="connection-card__status">${status}</div>
      </div>`;
    }).join("")}
  </div>`;
}

function renderReviewWorkspace() {
  return `
    <div class="section" style="margin-top:18px;">
      <div class="section__header"><div class="section__title">Opportunities Identified</div><div class="section__note">${PENDING_OPPORTUNITIES.length} identified — review each one individually</div></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Client</th><th>Opportunity Name</th><th>Business Context</th><th>Sector</th><th>Priority</th><th>Confidence</th><th>Source</th><th>Date Identified</th><th></th></tr></thead>
        <tbody>
          ${PENDING_OPPORTUNITIES.map(p => {
            const client = clientByName(p.clientName);
            const added = pendingAlreadyAdded(p);
            return `<tr class="clickable" data-action="view-pending-detail" data-id="${p.id}">
              <td>${escapeHtml(p.clientName)}</td>
              <td>${escapeHtml(p.opportunityType)}</td>
              <td>${escapeHtml(p.businessContext)}</td>
              <td>${escapeHtml(client ? client.sector : "")}</td>
              <td><span class="badge ${confidenceBadgeClass(p.confidence)}">${p.confidence}</span></td>
              <td><span class="badge ${confidenceBadgeClass(p.confidence)}">${p.confidence}</span></td>
              <td>${escapeHtml(p.sourceCategory)}</td>
              <td>${fmtDate(TODAY.toISOString().slice(0, 10))}</td>
              <td>
                <button class="btn btn--sm ${added ? "" : "btn--primary"}" data-action="add-to-pipeline" data-id="${p.id}" ${added ? "disabled" : ""}>${added ? "✓ Added" : "Add to Pipeline"}</button>
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table></div>
    </div>
  `;
}

function pendingToOppShape(p) {
  const client = clientByName(p.clientName);
  return {
    id: p.id,
    clientName: p.clientName,
    sector: client ? client.sector : "",
    product: p.product,
    opportunityType: p.opportunityType,
    signalSummary: p.summary,
    stage: "Identified",
    value: p.value,
    confidence: p.confidence,
    daysSinceAction: 0,
    rm: client ? client.rm : CURRENT_USER.id,
    source: "agent",
    sourceCategory: p.sourceCategory,
    provenance: `Source: Agent-surfaced — matched from a ${p.sourceCategory} signal`,
    createdDate: TODAY.toISOString().slice(0, 10),
    escalated: false,
    disposition: null,
    notes: [],
    dealIntelligence: null,
    lastRefreshed: TODAY.toISOString().slice(0, 10)
  };
}

function openPendingDetail(pendingId) {
  state.previewPendingId = pendingId;
  state.activeOppId = null;
  document.getElementById("fetchBackdrop").classList.remove("open");
  document.getElementById("oppBackdrop").classList.add("open");
  renderOppModal();
}

function addPendingToPipeline(pendingId) {
  if (state.fetchAddedIds.includes(pendingId)) return;
  const p = PENDING_OPPORTUNITIES.find(x => x.id === pendingId);
  if (!p) return;
  let client = clientByName(p.clientName);
  if (!client) {
    client = { id: "cl-" + uid().toLowerCase(), name: p.clientName, sector: "Industrials", rm: CURRENT_USER.id, tenureYears: 1 };
    CLIENTS.push(client);
  }
  const opp = pendingToOppShape(p);
  state.opportunities.push(opp);
  state.fetchAddedIds.push(pendingId);
  toastRich(["✓ Opportunity Added Successfully", `Client: ${p.clientName}`, `Opportunity: ${p.opportunityType}`, "Status: Added to Active Pipeline"]);
  renderFetchModal(FETCH_STEPS.length);
  renderAll();
}

/* ============================================================
   COVERAGE INTELLIGENCE
   ============================================================ */
/* Live product-penetration read per client — held products are whatever
   distinct products already appear among that client's opportunities;
   everything else in the fixed taxonomy is white space. */
function computeWhiteSpaceByClient() {
  const byClient = groupOpportunitiesByClient(state.opportunities);
  return byClient.map(({ clientName, opps }) => {
    const held = Array.from(new Set(opps.map(o => o.product)));
    const missing = PRODUCTS.filter(p => !held.includes(p));
    const priority = missing.length >= 3 ? "High" : missing.length >= 1 ? "Medium" : "Low";
    return { clientName, held, missing, priority };
  }).filter(w => w.missing.length > 0).sort((a, b) => b.missing.length - a.missing.length).slice(0, 6);
}

/* Every dGTL Pulse recommendation ends in an action: take ownership
   (if the logged-in RM already owns the client) or assign it to whoever
   dGTL Pulse recommends (with real, computed justification). */
function renderRecommendationActions({ title, clientName, priority, source, reason, linkedOppId }) {
  const client = clientByName(clientName);
  const isMine = !client || client.rm === CURRENT_USER.id;
  const attrs = `data-title="${escapeHtml(title)}" data-client="${escapeHtml(clientName)}" data-priority="${priority || "Medium"}" data-source="${escapeHtml(source || "dGTL Pulse Recommendation")}" data-reason="${escapeHtml(reason || "")}" ${linkedOppId ? `data-linked-opp="${linkedOppId}"` : ""}`;

  const existing = findTaskFor(title, clientName);
  if (existing) {
    const label = existing.owner === CURRENT_USER.id ? "✓ Added to My Tasks" : `✓ Assigned to ${escapeHtml(rmName(existing.owner))}`;
    return `<button class="btn btn--sm" disabled>${label}</button>`;
  }

  if (isMine) {
    return `<button class="btn btn--sm btn--task" data-action="add-my-task" ${attrs}>Add to My Tasks</button>`;
  }
  return `<button class="btn btn--sm btn--primary" data-action="open-assign" ${attrs}>Assign to Relationship Manager</button>`;
}

function renderCoverage() {
  const content = document.getElementById("content");
  let el = document.getElementById("view-coverage");
  if (!el) { el = document.createElement("div"); el.id = "view-coverage"; el.className = "view"; content.appendChild(el); }
  el.classList.add("active");

  const priorityOrder = { High: 0, Medium: 1, Low: 2 };
  const atRisk = myOpportunities().filter(o => ["Needs Attention", "Cold"].includes(computeStatus(o))).length;

  el.innerHTML = `
    <div class="view-header">
      <div class="view-header__eyebrow">dGTL Pulse</div>
      <div class="view-header__title">Coverage Intelligence</div>
      <div class="view-header__sub">Where should I focus today to maximise client value and revenue opportunities?</div>
    </div>

    <div class="card mb-8" style="margin-bottom:22px;">
      <div class="detail-block__title">dGTL Pulse Insight Panel</div>
      <div class="kpi-strip" style="margin-bottom:0;">
        <div class="kpi-tile"><div class="kpi-tile__label">Clients Requiring Attention</div><div class="kpi-tile__value">${COVERAGE_ATTENTION.length}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Opportunities Identified</div><div class="kpi-tile__value">${COVERAGE_OPPORTUNITIES.length}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Coverage Gaps</div><div class="kpi-tile__value">${COVERAGE_GAPS.length}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Relationships at Risk</div><div class="kpi-tile__value">${atRisk}</div><div class="kpi-tile__base">Live from your pipeline</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Upcoming Events</div><div class="kpi-tile__value">${COVERAGE_EVENTS.length}</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Next Best Actions</div><div class="kpi-tile__value">${COVERAGE_NEXT_ACTIONS.length}</div></div>
      </div>
      <div class="text-faint small mt-8">dGTL Pulse continuously transforms client, relationship and market intelligence into actionable coverage insights for your book.</div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Priority Clients</div></div>
      <div class="card-grid card-grid--3">
        ${COVERAGE_ATTENTION.slice().sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]).map(c => `
          <div class="product-card left-accent left-accent--amber card--stretch">
            <div class="product-card__head"><span class="product-card__name">${escapeHtml(c.clientName)}</span><span class="badge ${confidenceBadgeClass(c.priority)}">${c.priority}</span></div>
            <div class="brief-card__meta">${escapeHtml(c.sector)} · ${escapeHtml(c.reason)}</div>
            <div class="product-card__rationale">Suggested next action: ${escapeHtml(c.nextAction)}</div>
            <div class="product-card__next mb-8">AI confidence: <span class="badge ${confidenceBadgeClass(c.confidence)}">${c.confidence}</span></div>
            ${renderRecommendationActions({ title: `Follow up: ${c.clientName}`, clientName: c.clientName, priority: c.priority, reason: c.reason })}
          </div>
        `).join("")}
      </div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Opportunity Coverage</div></div>
      <div class="card-grid card-grid--3">
        ${COVERAGE_OPPORTUNITIES.slice().sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]).map(o => `
          <div class="product-card left-accent left-accent--purple card--stretch">
            <div class="product-card__head"><span class="product-card__name">${escapeHtml(o.clientName)}</span><span class="badge ${confidenceBadgeClass(o.priority)}">${o.priority}</span></div>
            <div class="brief-card__meta">${escapeHtml(o.category)}</div>
            <div class="product-card__rationale">${escapeHtml(o.context)}</div>
            <div class="product-card__next mb-8">Recommended action: ${escapeHtml(o.action)} · Confidence <span class="badge ${confidenceBadgeClass(o.confidence)}">${o.confidence}</span></div>
            ${renderRecommendationActions({ title: `${o.category}: ${o.clientName}`, clientName: o.clientName, priority: o.priority, reason: o.context })}
          </div>
        `).join("")}
      </div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Coverage Gaps</div></div>
      <div class="card-grid card-grid--2">
        ${COVERAGE_GAPS.slice().sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]).map(g => `
          <div class="product-card left-accent left-accent--green card--stretch">
            <div class="product-card__head"><span class="product-card__name">${escapeHtml(g.clientName)}</span><span class="badge ${confidenceBadgeClass(g.priority)}">${g.priority}</span></div>
            <div class="brief-card__meta">${escapeHtml(g.relationshipSummary)}</div>
            <div class="product-card__rationale"><strong>Opportunity area:</strong> ${escapeHtml(g.opportunityArea)}<br><strong>Suggested capability:</strong> ${escapeHtml(g.capability)}</div>
            <div class="product-card__next mb-8">AI recommendation: ${escapeHtml(g.recommendation)}</div>
            ${renderRecommendationActions({ title: `${g.opportunityArea}: ${g.clientName}`, clientName: g.clientName, priority: g.priority, reason: g.recommendation })}
          </div>
        `).join("")}
      </div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">White Space Analysis</div><div class="section__note">Banking products not yet held, by client</div></div>
      <div class="card-grid card-grid--3">
        ${computeWhiteSpaceByClient().map(w => `
          <div class="product-card left-accent left-accent--purple card--stretch">
            <div class="product-card__head"><span class="product-card__name">${escapeHtml(w.clientName)}</span><span class="badge ${confidenceBadgeClass(w.priority)}">${w.priority}</span></div>
            <div class="brief-card__meta">Held: ${w.held.length ? w.held.map(escapeHtml).join(", ") : "None yet"}</div>
            <div class="product-card__rationale">White space: ${w.missing.map(escapeHtml).join(", ")}</div>
            <div class="product-card__next">${w.held.length}/${PRODUCTS.length} products held</div>
          </div>
        `).join("")}
        ${!computeWhiteSpaceByClient().length ? `<div class="table-empty">No clients with active opportunities yet.</div>` : ""}
      </div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Upcoming Business Events</div></div>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th>Client</th><th>Event Summary</th><th>Potential Opportunity</th><th>Suggested Discussion Topic</th></tr></thead>
        <tbody>
          ${COVERAGE_EVENTS.map(e => `<tr>
            <td>${escapeHtml(e.clientName)}</td>
            <td>${escapeHtml(e.summary)}</td>
            <td>${escapeHtml(e.opportunity)}</td>
            <td>${escapeHtml(e.discussionTopic)}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Next Best Actions</div></div>
      <div class="card-grid card-grid--2">
        ${COVERAGE_NEXT_ACTIONS.slice().sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]).map(n => `
          <div class="product-card card--stretch">
            <div class="product-card__head"><span class="product-card__name">${escapeHtml(n.action)}</span><span class="badge ${confidenceBadgeClass(n.priority)}">${n.priority}</span></div>
            <div class="product-card__rationale"><strong>Reason:</strong> ${escapeHtml(n.reason)}<br><strong>Suggested discussion:</strong> ${escapeHtml(n.discussion)}</div>
            <div class="product-card__next mb-8">Products: ${n.products.map(escapeHtml).join(", ")} · Confidence <span class="badge ${confidenceBadgeClass(n.confidence)}">${n.confidence}</span></div>
            ${renderRecommendationActions({ title: n.action, clientName: n.clientName, priority: n.priority, reason: n.reason })}
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

/* ============================================================
   CLIENT WORKSPACE
   ============================================================ */
function generateMeetingBrief(clientName, opps) {
  const client = clientByName(clientName);
  const fact = publishedFact(clientName);
  const active = opps.filter(isIncludedInTotals);
  const topics = new Set();
  const products = new Set();
  const risks = [];
  active.forEach(o => {
    const intel = opportunityIntelligence(o);
    intel.discussionTopics.forEach(t => topics.add(t));
    intel.suggestedProducts.forEach(p => products.add(p.product));
    if (o.escalated) risks.push(`${o.opportunityType} is escalated and needs senior sponsorship.`);
    if (computeStatus(o) === "Needs Attention") risks.push(`${o.opportunityType} is overdue for action (${o.daysSinceAction} days in ${o.stage}).`);
    if (computeStatus(o) === "Cold") risks.push(`${o.opportunityType} has gone cold and needs a disposition decision.`);
  });
  const questions = [
    `How is ${clientName} thinking about ${active[0] ? active[0].opportunityType.toLowerCase() : "its current priorities"} right now?`,
    "What is the timeline for the next decision point?",
    "Are there other parts of the business we should be supporting?"
  ];
  return {
    businessContext: `${clientName} operates in ${client ? client.sector : "its"} sector. ${fact ? "Publicly reported: " + fact : ""}`,
    relationshipSummary: `${assignmentRationale((client || {}).rm || (opps[0] || {}).rm, clientName)}. ${opps.length} opportunit${opps.length === 1 ? "y" : "ies"} on file.`,
    recentDevelopments: opps.slice().sort((a, b) => b.createdDate.localeCompare(a.createdDate)).slice(0, 3).map(o => `${o.opportunityType} identified ${fmtDate(o.createdDate)}.`),
    discussionTopics: Array.from(topics).slice(0, 4),
    recommendedProducts: Array.from(products).slice(0, 3),
    questions,
    risks: risks.length ? risks : ["No material relationship risks identified right now."],
    nextBestActions: active.slice(0, 3).map(o => generateAiSuggestions(o)[0]).filter(Boolean).map(s => s.text)
  };
}

function buildBusinessTimeline(opps) {
  const events = [];
  opps.forEach(o => {
    events.push({ date: o.createdDate, label: `${o.opportunityType} identified for ${o.clientName}` });
    o.notes.forEach(n => events.push({ date: n.date, label: `Discussion logged — ${n.outcome}` }));
  });
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

function developmentCategory(fact) {
  const t = (fact || "").toLowerCase();
  if (/acqui|merger|takeover/.test(t)) return "Acquisition";
  if (/sustainab|net zero|carbon/.test(t)) return "Sustainability Programme";
  if (/digital|platform|technology/.test(t)) return "Digital Transformation";
  if (/result|revenue|profit|turnover/.test(t)) return "Annual Results";
  if (/expan|growth|new site|new store/.test(t)) return "Expansion";
  return "Business Update";
}

function relationshipTeam(client, opps) {
  const rmId = client ? client.rm : (opps[0] || {}).rm;
  const rm = TEAM.find(t => t.id === rmId);
  const coverage = TEAM.find(t => t.id === CURRENT_USER.id && t.id !== rmId) || TEAM.find(t => t.id !== rmId);
  return {
    relationshipManager: rm ? rm.name : "Unassigned",
    coverageBanker: coverage ? `${coverage.name} (also covers this relationship)` : (rm ? rm.name : "Unassigned"),
    productSpecialist: `Covered by ${rm ? rm.name : "the Relationship Manager"} — no dedicated specialist assigned`,
    industrySpecialist: `Covered by ${rm ? rm.name : "the Relationship Manager"} — no dedicated specialist assigned`
  };
}

function renderClientWorkspace() {
  const content = document.getElementById("content");
  let el = document.getElementById("view-client");
  if (!el) { el = document.createElement("div"); el.id = "view-client"; el.className = "view"; content.appendChild(el); }
  el.classList.add("active");

  const clientName = state.activeClientName;
  const client = clientByName(clientName);
  const opps = state.opportunities.filter(o => o.clientName === clientName);
  const activeOpps = opps.filter(isIncludedInTotals);
  const health = clientRelationshipHealth(opps);
  const portfolioValue = activeOpps.reduce((s, o) => s + o.value, 0);
  const fact = publishedFact(clientName);

  const engagementDates = opps.flatMap(o => [o.lastRefreshed, ...o.notes.map(n => n.date)]).filter(Boolean).sort();
  const lastEngagement = engagementDates.length ? fmtDate(engagementDates[engagementDates.length - 1]) : "No engagement logged yet";

  const brief = generateMeetingBrief(clientName, opps);
  const timeline = buildBusinessTimeline(opps);
  const team = relationshipTeam(client, opps);
  const clientTasks = state.tasks.filter(t => t.clientName === clientName);
  const mostRecentOpp = opps.slice().sort((a, b) => b.createdDate.localeCompare(a.createdDate))[0];

  const dpSummary = `${clientName} is ${health === "Healthy" ? "a healthy relationship" : health === "Needs Attention" ? "a relationship that needs attention" : "a relationship at risk"} with ${opps.length} opportunit${opps.length === 1 ? "y" : "ies"} on file${activeOpps.length ? ` (${activeOpps.length} active, ${fmtGBP(portfolioValue)} indicative)` : ""}. ${brief.recentDevelopments[0] || "No recent developments logged."} Commercially, ${activeOpps.length ? `the strongest opportunity is ${activeOpps[0].opportunityType.toLowerCase()}` : "there is no active opportunity right now"}${brief.discussionTopics.length ? ` — worth raising ${brief.discussionTopics.slice(0, 2).join(" and ").toLowerCase()} in the next conversation.` : "."}`;

  el.innerHTML = `
    <button class="btn btn--ghost btn--sm mb-8" data-action="back-to-pipeline">← Back to Clients</button>
    <div class="view-header">
      <div class="view-header__title">${escapeHtml(clientName)}</div>
      <div class="view-header__sub">${escapeHtml(client ? client.sector : "")} · ${escapeHtml(rmName(client ? client.rm : (opps[0] || {}).rm))}</div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Client Overview</div></div>
      <div class="kpi-strip">
        <div class="kpi-tile"><div class="kpi-tile__label">Relationship Health</div><div class="kpi-tile__value"><span class="badge ${healthBadgeClass(health)}">${health}</span></div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Portfolio Value</div><div class="kpi-tile__value">${fmtGBP(portfolioValue)}</div><div class="kpi-tile__base">Illustrative</div></div>
        <div class="kpi-tile"><div class="kpi-tile__label">Last Engagement</div><div class="kpi-tile__value" style="font-size:15px;">${lastEngagement}</div></div>
      </div>
      <div class="card mt-8"><div class="detail-block__title">Business Summary</div><div class="briefing-note">${fact ? escapeHtml("Publicly reported: " + fact) : "No published fact on file."}</div></div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Active Opportunities</div></div>
      ${!opps.length ? `<div class="table-empty">No opportunities on file for this client.</div>` : `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Opportunity</th><th>Stage</th><th>Priority</th><th>Owner</th><th>Status</th></tr></thead>
        <tbody>
          ${opps.map(o => `<tr class="clickable" data-action="open-opp" data-id="${o.id}">
            <td>${escapeHtml(o.opportunityType)}</td>
            <td>${escapeHtml(o.stage)}</td>
            <td><span class="badge ${confidenceBadgeClass(o.confidence)}">${o.confidence}</span></td>
            <td>${escapeHtml(rmName(o.rm))}</td>
            <td><span class="badge ${statusBadgeClass(computeStatus(o))}">${computeStatus(o)}</span></td>
          </tr>`).join("")}
        </tbody>
      </table></div>`}
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Business Timeline</div></div>
      ${!timeline.length ? `<div class="table-empty">No timeline events yet.</div>` : `<div class="card">
        ${timeline.map((t, i) => `<div class="timeline-step"><span class="timeline-step__dot">${i + 1}</span><div><div class="timeline-step__date">${fmtDate(t.date)}</div><div class="timeline-step__label">${escapeHtml(t.label)}</div></div></div>`).join("")}
      </div>`}
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">dGTL Pulse Client Summary</div></div>
      <div class="card"><div class="briefing-note">${escapeHtml(dpSummary)}</div></div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Recent Business Developments</div></div>
      ${!fact ? `<div class="table-empty">No published developments on file.</div>` : `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Category</th><th>Development</th></tr></thead>
        <tbody><tr><td><span class="badge badge--agent">${escapeHtml(developmentCategory(fact))}</span></td><td>${escapeHtml(fact)}</td></tr></tbody>
      </table></div>`}
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Assigned Tasks</div></div>
      ${!clientTasks.length ? `<div class="table-empty">No tasks assigned for this client.</div>` : `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Task</th><th>Owner</th><th>Priority</th><th>Due</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${clientTasks.map(t => `<tr>
            <td>${escapeHtml(t.title)}</td>
            <td>${escapeHtml(rmName(t.owner))}${t.owner === CURRENT_USER.id ? " (you)" : ""}</td>
            <td><span class="badge ${confidenceBadgeClass(t.priority)}">${t.priority}</span></td>
            <td>${fmtDueDate(t.dueDate)}</td>
            <td><span class="badge ${t.status === "Completed" ? "badge--active" : t.status === "Dismissed" ? "badge--parked" : t.status === "In Progress" ? "badge--attention" : "badge--rm"}">${t.status}</span></td>
            <td>${t.linkedOppId ? `<button class="btn btn--sm" data-action="open-opp" data-id="${t.linkedOppId}">Open Opportunity</button>` : ""}</td>
          </tr>`).join("")}
        </tbody>
      </table></div>`}
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Relationship Team</div></div>
      <div class="table-wrap"><table class="data-table">
        <tbody>
          <tr><td class="text-faint small" style="width:200px;">Relationship Manager</td><td>${escapeHtml(team.relationshipManager)}</td></tr>
          <tr><td class="text-faint small">Coverage Banker</td><td>${escapeHtml(team.coverageBanker)}</td></tr>
          <tr><td class="text-faint small">Product Specialist</td><td>${escapeHtml(team.productSpecialist)}</td></tr>
          <tr><td class="text-faint small">Industry Specialist</td><td>${escapeHtml(team.industrySpecialist)}</td></tr>
        </tbody>
      </table></div>
    </div>

    <div class="section">
      <div class="section__header"><div class="section__title">Documents</div></div>
      <div class="actions-grid">
        <button class="btn btn--sm" data-action="toggle-client-doc" data-doc="brief">Meeting Brief</button>
        ${mostRecentOpp ? `<button class="btn btn--sm" data-action="open-opp" data-id="${mostRecentOpp.id}">Opportunity Brief</button>` : `<button class="btn btn--sm" disabled>Opportunity Brief</button>`}
        <button class="btn btn--sm" data-action="toggle-client-doc" data-doc="notes">Relationship Notes</button>
        <button class="btn btn--sm" data-action="toggle-client-doc" data-doc="annual">Annual Report</button>
      </div>
      ${state.clientDocOpen === "brief" ? `<div class="card mt-8">
        <div class="detail-block"><div class="detail-block__title">Business Context</div><div class="briefing-note">${escapeHtml(brief.businessContext)}</div></div>
        <div class="detail-block"><div class="detail-block__title">Suggested Discussion Topics</div><div class="actions-grid">${brief.discussionTopics.map(t => `<span class="badge badge--agent">${escapeHtml(t)}</span>`).join("") || "—"}</div></div>
        <div class="detail-block"><div class="detail-block__title">Recommended Banking Products</div><div class="actions-grid">${brief.recommendedProducts.map(p => `<span class="badge badge--rm">${escapeHtml(p)}</span>`).join("") || "—"}</div></div>
        <div class="detail-block"><div class="detail-block__title">Questions to Ask</div><div class="briefing-note">${brief.questions.map(escapeHtml).join("<br>")}</div></div>
      </div>` : ""}
      ${state.clientDocOpen === "notes" ? `<div class="card mt-8">
        ${opps.some(o => o.notes.length) ? opps.flatMap(o => o.notes.map(n => `<div class="detail-block"><div class="text-faint small">${fmtDate(n.date)} · ${escapeHtml(o.opportunityType)} · ${escapeHtml(n.outcome)}</div><div class="briefing-note">${escapeHtml(n.summary)}</div></div>`)).join("") : `<div class="table-empty">No relationship notes logged yet.</div>`}
      </div>` : ""}
      ${state.clientDocOpen === "annual" ? `<div class="card mt-8"><div class="briefing-note">${fact ? escapeHtml("Publicly reported: " + fact) : "No published annual detail on file for this workspace."}</div></div>` : ""}
    </div>
  `;
}

/* ============================================================
   OPPORTUNITY DETAIL MODAL
   ============================================================ */
function openOppModal(id) {
  state.activeOppId = id;
  state.logMode = "manual";
  state.transcriptExtracted = null;
  document.getElementById("oppBackdrop").classList.add("open");
  renderOppModal();
}
function closeOppModal() {
  const wasPreview = !!state.previewPendingId;
  state.activeOppId = null;
  state.previewPendingId = null;
  document.getElementById("oppBackdrop").classList.remove("open");
  if (wasPreview && (state.fetchPhase === "review" || state.fetchPhase === "confirm-close")) {
    document.getElementById("fetchBackdrop").classList.add("open");
    renderFetchModal(FETCH_STEPS.length);
  }
}

function generateAiSuggestions(opp) {
  const suggestions = [];
  const status = computeStatus(opp);
  if (status === "Needs Attention") {
    suggestions.push({ text: `In "${opp.stage}" for ${opp.daysSinceAction} days with no update — consider a check-in call.`, why: "Overdue against the stage's normal aging threshold.", action: "log" });
  }
  if (opp.confidence === "Low") {
    suggestions.push({ text: "Confidence is Low — probe for a firmer signal on timing or budget before investing further prep.", why: "Weighted value materially discounted at Low confidence." });
  }
  if (opp.stage === "Proposal Sent") {
    suggestions.push({ text: "Proposal has been out — confirm receipt and offer a walkthrough call.", why: "Proposals left unconfirmed risk stalling silently.", action: "assign" });
  }
  if (opp.escalated) {
    suggestions.push({ text: "This opportunity is currently escalated — align with your manager before the next client touchpoint.", why: "Escalation flag is active." });
  }
  if (opp.source === "agent" && !opp.notes.length) {
    suggestions.push({ text: "Agent-surfaced opportunity with no logged discussion yet — validate the signal directly with the client.", why: "No relationship-manager confirmation on file." });
  }
  if (!suggestions.length) {
    suggestions.push({ text: "This opportunity is progressing normally — no action needed right now.", why: `Within the normal aging window for ${opp.stage}.` });
  }
  return suggestions.slice(0, 4);
}

function briefingNote(opp) {
  const status = computeStatus(opp);
  return `
    <p><strong>Situation:</strong> ${escapeHtml(opp.opportunityType)} for ${escapeHtml(opp.clientName)}, currently at ${escapeHtml(opp.stage)}.</p>
    <p><strong>Snapshot:</strong> ${escapeHtml(opp.sector)} sector · ${escapeHtml(opp.product)} · indicative estimate ${fmtGBP(opp.value)} · confidence ${opp.confidence} · status ${status}.</p>
    <p><strong>Relationship history:</strong> ${escapeHtml(assignmentRationale(opp.rm, opp.clientName))}. ${opp.notes.length ? `${opp.notes.length} discussion${opp.notes.length === 1 ? "" : "s"} logged.` : "No discussions logged yet."}</p>
    <p><strong>Recommended next step:</strong> ${escapeHtml(recommendedNextStep(opp))}</p>
  `;
}
function recommendedNextStep(opp) {
  if (computeStatus(opp) === "Cold") return "Disposition this opportunity — re-engage, park, or close.";
  if (opp.stage === "Identified") return "Confirm scope and budget with the client to move to In Discussion.";
  if (opp.stage === "In Discussion") return "Progress toward a proposal once requirements are confirmed.";
  if (opp.stage === "Proposal Sent") return "Follow up to confirm receipt and address any open questions.";
  return "Prepare mandate documentation and confirm internal credit sign-off.";
}

/* ---------------- Opportunity Detail — dGTL Pulse enrichment ---------------- */
/* Derives the richer briefing sections (business context, signal, evidence,
   cross-sell, discussion topics) purely from the opportunity's own fields
   and its single published fact — never inventing a new fact or figure. */
function publishedFact(clientName) {
  const r = REFERENCE_CLIENTS.find(c => c.company === clientName);
  return r ? r.fact : null;
}

function opportunityIntelligence(opp) {
  const fact = publishedFact(opp.clientName);
  const businessContext = `${opp.clientName} operates in ${opp.sector}. ${fact ? "Publicly reported: " + fact : "Existing relationship client."}`;
  const relationshipContext = `${assignmentRationale(opp.rm, opp.clientName)}. Provenance: ${opp.provenance}.`;
  const businessSignal = opp.sourceCategory ? `${opp.sourceCategory.replace(/\b\w/g, c => c.toUpperCase())} signal, last refreshed ${fmtDate(opp.lastRefreshed)}.` : "Logged directly by the relationship manager.";
  const sourceCategoryCap = (opp.sourceCategory || "").replace(/\b\w/g, c => c.toUpperCase());
  const whySurfaced = opp.source === "agent"
    ? `${sourceCategoryCap} tracking connects ${opp.clientName}'s known activity to a ${opp.product} opportunity — ${opp.signalSummary || opp.opportunityType}.`
    : `Identified directly by ${rmName(opp.rm)} from relationship knowledge, not an automated signal.`;
  const evidence = fact ? [`Publicly reported: "${fact}"`] : ["Existing relationship data on file."];
  if (opp.signalSummary) evidence.push(opp.signalSummary);

  const otherProducts = PRODUCTS.filter(p => p !== opp.product);
  const suggestedProducts = otherProducts.slice(0, 2).map(p => ({
    product: p,
    rationale: `Not yet held for this relationship — a natural adjacent conversation alongside ${opp.product.toLowerCase()}.`
  }));

  const businessImpact = `Winning this opportunity deepens the ${opp.clientName} relationship and opens adjacent ${otherProducts[0] || "product"} coverage — indicative estimate ${fmtGBP(opp.value)} at ${opp.confidence.toLowerCase()} confidence (${Math.round((CONFIDENCE_PROBABILITY[opp.confidence] || 0) * 100)}% weighting).`;

  const topicPool = [];
  const t = (opp.opportunityType + " " + (opp.signalSummary || "")).toLowerCase();
  if (/growth|expansion/.test(t)) topicPool.push("Growth financing");
  if (/working capital/.test(t)) topicPool.push("Working capital");
  if (/trade|export|international|cross-border/.test(t)) topicPool.push("Trade finance");
  if (/treasury|payments|liquidity/.test(t)) topicPool.push("Treasury & payments");
  if (/fx|hedg/.test(t)) topicPool.push("FX risk management");
  if (/sustainab/.test(t)) topicPool.push("Sustainability-linked financing");
  if (/advisory|capital markets|mandate/.test(t)) topicPool.push("Capital markets advisory");
  if (!topicPool.length) topicPool.push(opp.product);
  const discussionTopics = Array.from(new Set(topicPool)).slice(0, 3);

  const questionsToAsk = [
    `How is ${opp.clientName} thinking about ${opp.opportunityType.toLowerCase()} right now?`,
    "What is the timeline for the next decision point?",
    discussionTopics[0] ? `Who else is involved in the ${discussionTopics[0].toLowerCase()} conversation?` : "Who else should be involved in this conversation?"
  ];

  return { businessContext, relationshipContext, businessSignal, whySurfaced, evidence, suggestedProducts, businessImpact, discussionTopics, questionsToAsk };
}

function renderPendingPreviewModal() {
  const p = PENDING_OPPORTUNITIES.find(x => x.id === state.previewPendingId);
  if (!p) return;
  const modal = document.getElementById("oppModal");
  const opp = pendingToOppShape(p);
  const intel = opportunityIntelligence(opp);
  const added = pendingAlreadyAdded(p);

  modal.innerHTML = `
    <div class="modal__header">
      <div>
        <div class="modal__title">${escapeHtml(p.clientName)}</div>
        <div class="modal__subtitle">${escapeHtml(opp.sector)} · ${escapeHtml(p.opportunityType)} · <span class="badge badge--new">Pending Review</span></div>
      </div>
      <button class="modal__close" data-action="close-opp">✕</button>
    </div>
    <div class="modal__body">
      <div class="detail-block"><div class="detail-block__title">Opportunity Summary</div><div class="briefing-note">${escapeHtml(p.opportunityType)} — indicative estimate ${fmtGBP(p.value)}, <span class="badge ${confidenceBadgeClass(p.confidence)}">${p.confidence} confidence</span>.</div></div>
      <div class="detail-block"><div class="detail-block__title">Business Context</div><div class="briefing-note">${escapeHtml(intel.businessContext)}</div></div>
      <div class="detail-block"><div class="detail-block__title">Public Business Signal</div><div class="briefing-note">${escapeHtml(intel.businessSignal)}</div></div>
      <div class="detail-block"><div class="detail-block__title">Relationship Context</div><div class="briefing-note">${escapeHtml(intel.relationshipContext)}</div></div>
      <div class="detail-block"><div class="detail-block__title">Why dGTL Core Identified This</div><div class="briefing-note">${escapeHtml(intel.whySurfaced)}</div></div>
      <div class="detail-block"><div class="detail-block__title">Supporting Evidence</div><div class="ai-suggestions">${intel.evidence.map(e => `<div class="ai-suggestion"><div class="ai-suggestion__text">${escapeHtml(e)}</div></div>`).join("")}</div></div>
      <div class="detail-block"><div class="detail-block__title">AI Opportunity Brief</div><div class="briefing-note">${escapeHtml(p.summary)}</div></div>
      <div class="detail-block"><div class="detail-block__title">Suggested Banking Products</div><div class="card-grid card-grid--2">${intel.suggestedProducts.map(sp => `<div class="product-card card--stretch"><div class="product-card__head"><span class="product-card__name">${escapeHtml(sp.product)}</span></div><div class="product-card__rationale">${escapeHtml(sp.rationale)}</div></div>`).join("")}</div></div>
      <div class="detail-block"><div class="detail-block__title">Potential Business Impact</div><div class="briefing-note">${escapeHtml(intel.businessImpact)}</div></div>
      <div class="detail-block"><div class="detail-block__title">Recommended Discussion Topics</div><div class="actions-grid">${intel.discussionTopics.map(t => `<span class="badge badge--agent">${escapeHtml(t)}</span>`).join("")}</div></div>
      <div class="detail-block"><div class="detail-block__title">Questions to Ask</div><div class="briefing-note">${intel.questionsToAsk.map(escapeHtml).join("<br>")}</div></div>
      <div class="detail-block"><div class="detail-block__title">Assigned Relationship Manager</div><div class="briefing-note">${escapeHtml(assignmentRationale(opp.rm, p.clientName))}</div></div>
      <div class="detail-block"><div class="detail-block__title">Confidence</div><div class="briefing-note"><span class="badge ${confidenceBadgeClass(p.confidence)}">${p.confidence}</span> — weighted at ${Math.round((CONFIDENCE_PROBABILITY[p.confidence] || 0) * 100)}% of the indicative estimate.</div></div>
    </div>
    <div class="modal__footer">
      <button class="btn" data-action="close-opp">Close</button>
      <button class="btn ${added ? "" : "btn--primary"}" data-action="add-to-pipeline" data-id="${p.id}" ${added ? "disabled" : ""}>${added ? "✓ Added to Pipeline" : "Add to Pipeline"}</button>
    </div>
  `;
}

function renderOppModal() {
  if (state.previewPendingId) { renderPendingPreviewModal(); return; }
  const opp = oppById(state.activeOppId);
  if (!opp) return;
  const modal = document.getElementById("oppModal");
  const status = computeStatus(opp);
  const stageIdx = STAGES.indexOf(opp.stage);
  const suggestions = generateAiSuggestions(opp);
  const isColdOrParked = status === "Cold" || status === "Parked";
  const intel = opportunityIntelligence(opp);

  modal.innerHTML = `
    <div class="modal__header">
      <div>
        <div class="modal__title">${escapeHtml(opp.clientName)}</div>
        <div class="modal__subtitle">${opp.id} · ${escapeHtml(opp.sector)} · ${escapeHtml(opp.product)} · <span class="badge ${statusBadgeClass(status)}">${status}</span> <span class="badge ${opp.source === "agent" ? "badge--agent" : "badge--rm"}">${opp.source === "agent" ? "Agent-surfaced" : "RM-sourced"}</span> ${opp.escalated ? `<span class="badge badge--escalated">Escalated</span>` : ""}</div>
        <div class="modal__subtitle mt-8">${escapeHtml(opp.provenance)}</div>
      </div>
      <button class="modal__close" data-action="close-opp">✕</button>
    </div>
    <div class="modal__body">

      <div class="detail-block">
        <div class="detail-block__title">Opportunity Summary</div>
        <div class="briefing-note">${escapeHtml(opp.opportunityType)} — indicative estimate ${fmtGBP(opp.value)}, ${escapeHtml(opp.stage)}, <span class="badge ${confidenceBadgeClass(opp.confidence)}">${opp.confidence} confidence</span>.</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Business Context</div>
        <div class="briefing-note">${escapeHtml(intel.businessContext)}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Relationship Context</div>
        <div class="briefing-note">${escapeHtml(intel.relationshipContext)}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Business Signal</div>
        <div class="briefing-note">${escapeHtml(intel.businessSignal)}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Why dGTL Core Surfaced This</div>
        <div class="briefing-note">${escapeHtml(intel.whySurfaced)}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Supporting Evidence</div>
        <div class="ai-suggestions">
          ${intel.evidence.map(e => `<div class="ai-suggestion"><div class="ai-suggestion__text">${escapeHtml(e)}</div></div>`).join("")}
        </div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Opportunity Brief</div>
        <div class="briefing-note">${briefingNote(opp)}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Suggested Banking Products</div>
        <div class="card-grid card-grid--2">
          ${intel.suggestedProducts.map(p => `
            <div class="product-card card--stretch">
              <div class="product-card__head"><span class="product-card__name">${escapeHtml(p.product)}</span></div>
              <div class="product-card__rationale">${escapeHtml(p.rationale)}</div>
            </div>
          `).join("")}
        </div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Business Impact</div>
        <div class="briefing-note">${escapeHtml(intel.businessImpact)}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Recommended Discussion Topics</div>
        <div class="actions-grid">${intel.discussionTopics.map(t => `<span class="badge badge--agent">${escapeHtml(t)}</span>`).join("")}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Questions to Ask</div>
        <div class="briefing-note">${intel.questionsToAsk.map(escapeHtml).join("<br>")}</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">AI Confidence</div>
        <div class="briefing-note"><span class="badge ${confidenceBadgeClass(opp.confidence)}">${opp.confidence}</span> — weighted at ${Math.round((CONFIDENCE_PROBABILITY[opp.confidence] || 0) * 100)}% of the indicative estimate for pipeline totals.</div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Next Best Action</div>
        <div class="ai-suggestions">
          ${suggestions.map(s => `
            <div class="ai-suggestion">
              <div><div class="ai-suggestion__text">${escapeHtml(s.text)}</div><div class="ai-suggestion__why">${escapeHtml(s.why)}</div></div>
              ${s.action === "log" ? `<button class="btn btn--sm" data-action="quick-log-focus">Log call</button>` : ""}
              ${s.action === "assign" ? `<button class="btn btn--sm" data-action="quick-assign" data-id="${opp.id}">Assign follow-up</button>` : ""}
            </div>
          `).join("")}
        </div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Actions</div>
        <div class="stage-tracker">
          ${STAGES.map((s, i) => `<div class="stage-tracker__step ${i < stageIdx ? "done" : ""} ${i === stageIdx ? "current" : ""}">${s}</div>`).join("")}
        </div>
        <div class="actions-grid mt-8">
          <button class="btn" data-action="accept-opp" data-id="${opp.id}">Assign to Me</button>
          <button class="btn" data-action="reassign-open" data-id="${opp.id}">Assign Relationship Manager</button>
          <button class="btn btn--task" data-action="add-my-task" data-title="${escapeHtml(opp.opportunityType)}" data-client="${escapeHtml(opp.clientName)}" data-priority="${opp.confidence}" data-source="Opportunity" data-linked-opp="${opp.id}" ${taskAlreadyExists(opp.opportunityType, opp.clientName, CURRENT_USER.id) ? "disabled" : ""}>${taskAlreadyExists(opp.opportunityType, opp.clientName, CURRENT_USER.id) ? "✓ Added to My Tasks" : "Add to My Tasks"}</button>
          <button class="btn" data-action="quick-assign" data-id="${opp.id}">Schedule Follow-up</button>
          <button class="btn" data-action="open-client" data-client="${escapeHtml(opp.clientName)}">Generate Meeting Brief</button>
          <button class="btn" data-action="escalate-opp" data-id="${opp.id}">${opp.escalated ? "Clear Escalation" : "Escalate"}</button>
          <button class="btn btn--primary" data-action="advance-stage" data-id="${opp.id}" ${stageIdx >= STAGES.length - 1 ? "disabled" : ""}>Move Stage →</button>
        </div>
        <div class="actions-grid mt-8">
          ${isColdOrParked ? `<button class="btn btn--sm" data-action="disposition" data-id="${opp.id}" data-disposition="re-engage">Re-engage</button>` : ""}
          <button class="btn btn--sm" data-action="disposition" data-id="${opp.id}" data-disposition="park">Park Opportunity</button>
          <button class="btn btn--sm btn--danger" data-action="disposition" data-id="${opp.id}" data-disposition="close">Close Opportunity</button>
        </div>
      </div>

      <div class="detail-block">
        <div class="detail-block__title">Log Discussion Outcome</div>
        <div class="segmented log-toggle">
          <button class="segmented__item ${state.logMode === "manual" ? "active" : ""}" data-action="log-mode" data-mode="manual">Manual notes</button>
          <button class="segmented__item ${state.logMode === "transcript" ? "active" : ""}" data-action="log-mode" data-mode="transcript">Transcript upload</button>
        </div>
        <div id="logModeBody">${state.logMode === "manual" ? renderManualLogForm(opp) : renderTranscriptLogForm(opp)}</div>
      </div>

      ${opp.notes.length ? renderPastNotes(opp) : ""}

      ${opp.dealIntelligence ? renderDealIntelligence(opp) : ""}
    </div>
  `;
}

function renderPastNotes(opp) {
  return `
    <div class="detail-block">
      <div class="detail-block__title">Discussion History</div>
      ${opp.notes.slice().reverse().map(n => `
        <div class="card mb-8">
          <div class="flex-between"><strong class="small">${fmtDate(n.date)} — ${escapeHtml(n.outcome)}</strong>${n.extracted ? `<span class="extracted-label">Extracted from transcript</span>` : ""}</div>
          <div class="small text-grey mt-8">${escapeHtml(n.summary)}</div>
          ${n.followUpDate ? `<div class="small text-faint mt-8">Follow-up suggested: ${fmtDate(n.followUpDate)}</div>` : ""}
        </div>
      `).join("")}
    </div>
  `;
}

function renderManualLogForm(opp) {
  return `
    <div class="form-group">
      <label class="form-label">Outcome</label>
      <select class="form-select" id="manualOutcome">
        <option>Positive</option><option>Neutral</option><option>Needs follow-up</option><option>Not interested</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Notes</label>
      <textarea class="form-textarea" id="manualNotes" placeholder="What happened on the call?"></textarea>
    </div>
    <button class="btn btn--primary" data-action="save-manual-log" data-id="${opp.id}">Save discussion log</button>
  `;
}

function renderTranscriptLogForm(opp) {
  const ex = state.transcriptExtracted;
  return `
    <div class="form-group">
      <label class="form-label">Upload transcript (.txt / .pdf / .docx)</label>
      <input type="file" class="form-input" id="transcriptFile" accept=".txt,.pdf,.docx" />
    </div>
    <div class="form-group">
      <label class="form-label">Or paste transcript text</label>
      <textarea class="form-textarea" id="transcriptText" placeholder="Paste call transcript here...">${ex ? escapeHtml(ex.rawText || "") : ""}</textarea>
    </div>
    <button class="btn" data-action="extract-transcript" data-id="${opp.id}">Extract</button>
    <div id="transcriptProcessing"></div>
    ${ex ? renderExtractedFields(ex) : ""}
  `;
}

function renderExtractedFields(ex) {
  return `
    <div class="card mt-8">
      <div class="form-group">
        <label class="form-label">Outcome <span class="extracted-label">Extracted from transcript</span></label>
        <select class="form-select" id="exOutcome">
          ${["Positive", "Neutral", "Needs follow-up", "Not interested"].map(o => `<option ${ex.outcome === o ? "selected" : ""}>${o}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Summary <span class="extracted-label">Extracted from transcript</span></label>
        <textarea class="form-textarea" id="exSummary">${escapeHtml(ex.summary)}</textarea>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Suggested follow-up date <span class="extracted-label">Extracted</span></label>
          <input type="date" class="form-input" id="exFollowUp" value="${ex.followUpDate}" />
        </div>
        <div class="form-group">
          <label class="form-label">Stage suggestion <span class="extracted-label">Extracted</span></label>
          <select class="form-select" id="exStage">
            ${STAGES.map(s => `<option ${ex.stageSuggestion === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
      </div>
      <button class="btn btn--primary" data-action="save-transcript-log" data-id="${state.activeOppId}">Save discussion log</button>
    </div>
  `;
}

function extractFromTranscript(text) {
  const lower = text.toLowerCase();
  let outcome = "Neutral";
  if (/(excited|keen|move forward|let's proceed|happy to proceed|great fit)/.test(lower)) outcome = "Positive";
  else if (/(not interested|no longer|pass on this|decline)/.test(lower)) outcome = "Not interested";
  else if (/(get back to you|need time|check internally|follow up|circle back)/.test(lower)) outcome = "Needs follow-up";

  let stageSuggestion = oppById(state.activeOppId).stage;
  if (/(send.*proposal|proposal.*ready|term sheet)/.test(lower)) stageSuggestion = "Proposal Sent";
  else if (/(mandate|sign off|credit committee|legal docs)/.test(lower)) stageSuggestion = "Progressing to Mandate";
  else if (/(discuss|exploring|walkthrough)/.test(lower)) stageSuggestion = "In Discussion";

  const firstSentence = text.split(/[.!\n]/).map(s => s.trim()).filter(Boolean).slice(0, 2).join(". ");
  const summary = firstSentence ? (firstSentence.endsWith(".") ? firstSentence : firstSentence + ".") : "Call discussed current status and next steps.";

  const followUpDays = outcome === "Needs follow-up" ? 5 : outcome === "Positive" ? 7 : 14;
  return {
    rawText: text,
    outcome,
    summary,
    followUpDate: todayPlus(followUpDays),
    stageSuggestion
  };
}

function generateDealIntelligence(text) {
  const lower = text.toLowerCase();
  const signals = [];
  if (/(price|expensive|cost|fee|pricing)/.test(lower)) signals.push("Price sensitivity");
  if (/(other bank|competitor|another offer|comparing)/.test(lower)) signals.push("Competitive pressure");
  if (/(need time|check internally|get back to you|circle back|delay)/.test(lower)) signals.push("Decision-stalling");
  if (/(urgent|deadline|asap|time-sensitive|quickly)/.test(lower)) signals.push("Urgency");

  let tone = "Neutral";
  let urgency = "Standard";
  let confidence = "Medium";
  if (/(excited|keen|great fit|happy to proceed)/.test(lower)) { tone = "Positive"; confidence = "High"; }
  if (/(not interested|decline|pass on this)/.test(lower)) { tone = "Negative"; confidence = "High"; }
  if (signals.includes("Urgency")) urgency = "Elevated";

  const justification = `Language patterns in the transcript suggest a ${tone.toLowerCase()} tone with ${urgency.toLowerCase()} urgency.`;

  const actions = [];
  if (signals.includes("Price sensitivity")) actions.push("Prepare a pricing comparison ahead of the next call.");
  if (signals.includes("Competitive pressure")) actions.push("Reinforce relationship value beyond price on the next touchpoint.");
  if (signals.includes("Decision-stalling")) actions.push("Set a firm follow-up date before the call ends next time.");
  if (signals.includes("Urgency")) actions.push("Prioritise a response within 48 hours.");
  if (!actions.length) actions.push("Continue with the standard next-step cadence for this stage.");
  if (actions.length < 2) actions.push("Confirm the next milestone date in writing.");

  return { tone, urgency, confidence, justification, signals, actions: actions.slice(0, 4) };
}

function renderDealIntelligence(opp) {
  const di = opp.dealIntelligence;
  return `
    <div class="section">
      <div class="collapsible" id="dealIntelCollapsible">
        <button class="collapsible__toggle" data-action="toggle-collapse" data-target="dealIntelCollapsible">
          <span>Deal Intelligence</span><span class="collapsible__chevron">▾</span>
        </button>
        <div class="collapsible__body hidden">
          <div class="deal-intel">
            <div class="mb-8"><span class="badge ${confidenceBadgeClass(di.confidence)}">${di.confidence} confidence</span> — tone reads as <strong>${di.tone}</strong>, urgency <strong>${di.urgency}</strong>.</div>
            <div class="text-faint mb-8">${escapeHtml(di.justification)}</div>
            ${di.signals.length ? `<div class="mb-8"><strong class="small">Detected signals</strong>${di.signals.map(s => `<div class="deal-intel__signal"><span class="deal-intel__dot"></span>${s}</div>`).join("")}</div>` : `<div class="mb-8 text-faint">No strong behavioural signals detected.</div>`}
            <div><strong class="small">Suggested next-call actions</strong>${di.actions.map(a => `<div class="deal-intel__signal"><span class="deal-intel__dot"></span>${escapeHtml(a)}</div>`).join("")}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/* ---------------- Opportunity mutations ---------------- */
function acceptOpportunity(id) {
  const opp = oppById(id);
  opp.daysSinceAction = 0;
  opp.lastRefreshed = TODAY.toISOString().slice(0, 10);
  toast(`Accepted ${opp.clientName} — ${opp.id}`);
  renderAll();
}
function escalateOpportunity(id) {
  const opp = oppById(id);
  opp.escalated = !opp.escalated;
  opp.escalationNote = opp.escalated ? "Escalated by " + CURRENT_USER.name + " — needs senior sponsorship." : "";
  toast(opp.escalated ? `Escalated ${opp.clientName}` : `Escalation cleared for ${opp.clientName}`);
  renderAll();
}
function advanceStage(id) {
  const opp = oppById(id);
  const idx = STAGES.indexOf(opp.stage);
  if (idx < STAGES.length - 1) {
    opp.stage = STAGES[idx + 1];
    opp.daysSinceAction = 0;
    toast(`${opp.clientName} moved to ${opp.stage}`);
    renderAll();
  }
}
function assignFollowUp(id) {
  const opp = oppById(id);
  opp.daysSinceAction = 0;
  opp.notes.push({ date: TODAY.toISOString().slice(0, 10), outcome: "Needs follow-up", summary: "Follow-up task assigned by " + CURRENT_USER.name + ".", followUpDate: todayPlus(3), extracted: false });
  toast(`Follow-up assigned for ${opp.clientName}`);
  renderAll();
}
function dispositionOpportunity(id, action) {
  const opp = oppById(id);
  if (action === "re-engage") { opp.disposition = null; opp.daysSinceAction = 0; toast(`${opp.clientName} re-engaged`); }
  else if (action === "park") { opp.disposition = "parked"; toast(`${opp.clientName} parked`); }
  else if (action === "close") { opp.disposition = "closed-lost"; toast(`${opp.clientName} closed — not progressing`); }
  renderAll();
}
function saveManualLog(id) {
  const outcome = document.getElementById("manualOutcome").value;
  const notes = document.getElementById("manualNotes").value.trim();
  if (!notes) { toast("Add a note before saving."); return; }
  const opp = oppById(id);
  opp.notes.push({ date: TODAY.toISOString().slice(0, 10), outcome, summary: notes, followUpDate: null, extracted: false });
  opp.daysSinceAction = 0;
  opp.dealIntelligence = generateDealIntelligence(notes);
  toast("Discussion log saved.");
  renderAll();
}
function saveTranscriptLog(id) {
  const ex = state.transcriptExtracted;
  const outcome = document.getElementById("exOutcome").value;
  const summary = document.getElementById("exSummary").value;
  const followUpDate = document.getElementById("exFollowUp").value;
  const stageSuggestion = document.getElementById("exStage").value;
  const opp = oppById(id);
  opp.notes.push({ date: TODAY.toISOString().slice(0, 10), outcome, summary, followUpDate, extracted: true });
  opp.daysSinceAction = 0;
  opp.stage = stageSuggestion;
  opp.dealIntelligence = generateDealIntelligence(ex.rawText);
  state.transcriptExtracted = null;
  toast("Discussion log saved from transcript.");
  renderAll();
}

/* ============================================================
   ADD OPPORTUNITY MODAL
   ============================================================ */
function openAddOppModal(returnView) {
  state.addOppReturnView = returnView || state.view;
  const backdrop = document.getElementById("addOppBackdrop");
  const modal = document.getElementById("addOppModal");
  modal.innerHTML = `
    <div class="modal__header">
      <div><div class="modal__title">Add Opportunity</div><div class="modal__subtitle">Log a lead you've sourced directly.</div></div>
      <button class="modal__close" data-action="close-add-opp">✕</button>
    </div>
    <div class="modal__body">
      <div class="form-group">
        <label class="form-label">Client</label>
        <input class="form-input" list="clientList" id="addOppClient" placeholder="Existing client, or type a new client name" autocomplete="off" />
        <datalist id="clientList">${CLIENTS.map(c => `<option value="${escapeHtml(c.name)}">`).join("")}</datalist>
        <div class="form-hint" id="addOppClientHint">Start typing — pick an existing client or enter a new one.</div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Sector</label>
          <select class="form-select" id="addOppSector">${SECTORS.map(s => `<option>${s}</option>`).join("")}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Product line</label>
          <select class="form-select" id="addOppProduct">${PRODUCTS.map(p => `<option>${p}</option>`).join("")}</select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Opportunity type</label>
        <input class="form-input" id="addOppType" placeholder="e.g. Working capital facility" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Estimated value (£)</label>
          <input class="form-input" type="number" id="addOppValue" placeholder="e.g. 15000000" />
        </div>
        <div class="form-group">
          <label class="form-label">Confidence</label>
          <select class="form-select" id="addOppConfidence"><option>High</option><option selected>Medium</option><option>Low</option></select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Notes — how did this lead come about?</label>
        <textarea class="form-textarea" id="addOppNotes"></textarea>
      </div>
    </div>
    <div class="modal__footer">
      <button class="btn" data-action="close-add-opp">Cancel</button>
      <button class="btn btn--primary" data-action="save-add-opp">Save opportunity</button>
    </div>
  `;
  backdrop.classList.add("open");

  const clientInput = document.getElementById("addOppClient");
  const sectorSelect = document.getElementById("addOppSector");
  const hint = document.getElementById("addOppClientHint");
  clientInput.addEventListener("input", () => {
    const name = clientInput.value.trim();
    const match = CLIENTS.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (!name) {
      sectorSelect.disabled = false;
      hint.textContent = "Start typing — pick an existing client or enter a new one.";
    } else if (match) {
      sectorSelect.value = match.sector;
      sectorSelect.disabled = true;
      hint.textContent = `Existing client — sector locked to ${match.sector}, owned by ${rmName(match.rm)}.`;
    } else {
      sectorSelect.disabled = false;
      hint.textContent = `"${name}" is a new client — it will be added to your book with the sector below.`;
    }
  });
}
function closeAddOppModal() { document.getElementById("addOppBackdrop").classList.remove("open"); }
function saveAddOpportunity() {
  const clientName = document.getElementById("addOppClient").value.trim();
  const sector = document.getElementById("addOppSector").value;
  const product = document.getElementById("addOppProduct").value;
  const opportunityType = document.getElementById("addOppType").value.trim() || "New opportunity";
  const value = Number(document.getElementById("addOppValue").value) || 0;
  const confidence = document.getElementById("addOppConfidence").value;
  const notes = document.getElementById("addOppNotes").value.trim();
  if (!clientName) { toast("Client name is required."); return; }

  let client = clientByName(clientName);
  let isNewClient = false;
  if (!client) {
    client = { id: "cl-" + clientName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""), name: clientName, sector, rm: CURRENT_USER.id, tenureYears: 0 };
    CLIENTS.push(client);
    isNewClient = true;
  }

  const opp = {
    id: uid(),
    clientName, sector: client.sector, product, opportunityType,
    stage: "Identified",
    value, confidence,
    daysSinceAction: 0,
    rm: CURRENT_USER.id,
    source: "rm",
    sourceCategory: null,
    provenance: "Source: Relationship manager — logged directly",
    createdDate: TODAY.toISOString().slice(0, 10),
    escalated: false,
    disposition: null,
    notes: notes ? [{ date: TODAY.toISOString().slice(0, 10), outcome: "Neutral", summary: notes, followUpDate: null, extracted: false }] : [],
    dealIntelligence: null,
    lastRefreshed: TODAY.toISOString().slice(0, 10)
  };
  state.opportunities.push(opp);
  closeAddOppModal();
  toast(isNewClient ? `New client added — ${clientName}. Opportunity created.` : `Opportunity created — ${clientName}`);
  renderAll();
}

/* ============================================================
   REASSIGN MODAL (Manager View)
   ============================================================ */
function openReassignModal(id) {
  state.reassignOppId = id;
  const opp = oppById(id);
  const backdrop = document.getElementById("reassignBackdrop");
  const modal = document.getElementById("reassignModal");
  modal.innerHTML = `
    <div class="modal__header">
      <div><div class="modal__title">Reassign Opportunity</div><div class="modal__subtitle">${escapeHtml(opp.clientName)} · currently ${escapeHtml(rmName(opp.rm))}</div></div>
      <button class="modal__close" data-action="close-reassign">✕</button>
    </div>
    <div class="modal__body">
      <div class="form-group">
        <label class="form-label">New RM</label>
        <select class="form-select" id="reassignRm">
          ${TEAM.filter(t => t.id !== opp.rm).map(t => `<option value="${t.id}">${t.name}</option>`).join("")}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">Reason</label>
        <textarea class="form-textarea" id="reassignReason" placeholder="Why is this being reassigned?"></textarea>
      </div>
    </div>
    <div class="modal__footer">
      <button class="btn" data-action="close-reassign">Cancel</button>
      <button class="btn btn--primary" data-action="save-reassign">Reassign</button>
    </div>
  `;
  backdrop.classList.add("open");
}
function closeReassignModal() { document.getElementById("reassignBackdrop").classList.remove("open"); }
function saveReassign() {
  const opp = oppById(state.reassignOppId);
  const newRm = document.getElementById("reassignRm").value;
  const reason = document.getElementById("reassignReason").value.trim();
  const oldRmName = rmName(opp.rm);
  opp.rm = newRm;
  opp.escalated = false;
  toast(`${opp.clientName} reassigned from ${oldRmName} to ${rmName(newRm)}${reason ? " — " + reason : ""}`);
  closeReassignModal();
  renderAll();
}

/* ============================================================
   INFO MODAL (profile items)
   ============================================================ */
function openInfoModal(label) {
  const backdrop = document.getElementById("infoBackdrop");
  const modal = document.getElementById("infoModal");
  modal.innerHTML = `
    <div class="modal__header"><div class="modal__title">${escapeHtml(label)}</div><button class="modal__close" data-action="close-info">✕</button></div>
    <div class="modal__body"><p class="small text-grey">This section is illustrative only within this workspace.</p></div>
  `;
  backdrop.classList.add("open");
}
function closeInfoModal() { document.getElementById("infoBackdrop").classList.remove("open"); }

/* ============================================================
   SEARCH & NOTIFICATIONS
   ============================================================ */
function renderNotifications() {
  const dropdown = document.getElementById("notifDropdown");
  dropdown.innerHTML = state.notifications.map(n => `
    <div class="notif-item"><div class="notif-item__title">${escapeHtml(n.title)}</div><div class="notif-item__meta">${escapeHtml(n.meta)}</div></div>
  `).join("") || `<div class="notif-item">No notifications.</div>`;
}

function runSearch(term) {
  const resultsEl = document.getElementById("searchResults");
  if (!term) { resultsEl.classList.add("hidden"); return; }
  const t = term.toLowerCase();
  const matches = myOpportunities().filter(o => o.clientName.toLowerCase().includes(t) || o.sector.toLowerCase().includes(t) || o.product.toLowerCase().includes(t));
  resultsEl.innerHTML = matches.length ? matches.slice(0, 8).map(o => `
    <div class="search-result-item" data-action="open-opp" data-id="${o.id}">
      <div class="search-result-item__title">${escapeHtml(o.clientName)}</div>
      <div class="search-result-item__meta">${escapeHtml(o.sector)} · ${escapeHtml(o.stage)} · ${fmtGBP(o.value)}</div>
    </div>`).join("") : `<div class="search-empty">No matches in your pipeline.</div>`;
  resultsEl.classList.remove("hidden");
}

/* ============================================================
   INIT / EVENT DELEGATION
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-item").forEach(item => {
    item.addEventListener("click", e => { e.preventDefault(); setView(item.dataset.view); });
  });

  document.getElementById("sidebarToggle").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("collapsed");
  });

  document.querySelector('[data-action="toggle-search"]').addEventListener("click", () => {
    const box = document.getElementById("searchBox");
    box.classList.toggle("open");
    if (box.classList.contains("open")) document.getElementById("searchInput").focus();
    else document.getElementById("searchResults").classList.add("hidden");
  });
  document.getElementById("searchInput").addEventListener("input", e => runSearch(e.target.value));

  document.querySelector('[data-action="toggle-notifications"]').addEventListener("click", e => {
    e.stopPropagation();
    document.getElementById("notifDropdown").classList.toggle("hidden");
    document.getElementById("profileDropdown").classList.add("hidden");
  });
  document.querySelector('[data-action="toggle-profile"]').addEventListener("click", e => {
    e.stopPropagation();
    document.getElementById("profileDropdown").classList.toggle("hidden");
    document.getElementById("notifDropdown").classList.add("hidden");
  });
  document.addEventListener("click", () => {
    document.getElementById("notifDropdown").classList.add("hidden");
    document.getElementById("profileDropdown").classList.add("hidden");
    document.getElementById("searchResults").classList.add("hidden");
  });

  document.getElementById("taskAssignBackdrop").addEventListener("click", e => { if (e.target === e.currentTarget) closeAssignModal(); });
  document.getElementById("tasksDrawerBackdrop").addEventListener("click", e => { if (e.target === e.currentTarget) closeTasksDrawer(); });

  [document.getElementById("oppBackdrop"), document.getElementById("addOppBackdrop"), document.getElementById("reassignBackdrop"), document.getElementById("infoBackdrop")].forEach(backdrop => {
    backdrop.addEventListener("click", e => { if (e.target === backdrop) backdrop.classList.remove("open"); });
  });
  document.getElementById("fetchBackdrop").addEventListener("click", e => {
    if (e.target === e.currentTarget) requestCloseFetchModal();
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    if (document.getElementById("fetchBackdrop").classList.contains("open")) { requestCloseFetchModal(); return; }
    document.getElementById("tasksDrawerBackdrop").classList.remove("open");
    document.querySelectorAll(".overlay-backdrop.open").forEach(b => b.classList.remove("open"));
  });

  document.body.addEventListener("click", e => {
    const target = e.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;

    if (action === "open-opp") openOppModal(id);
    else if (action === "close-opp") closeOppModal();
    else if (action === "open-add-opp") openAddOppModal(target.dataset.return);
    else if (action === "close-add-opp") closeAddOppModal();
    else if (action === "save-add-opp") saveAddOpportunity();
    else if (action === "reassign-open") openReassignModal(id);
    else if (action === "close-reassign") closeReassignModal();
    else if (action === "save-reassign") saveReassign();
    else if (action === "open-fetch") openFetchModal();
    else if (action === "close-fetch") requestCloseFetchModal();
    else if (action === "continue-reviewing") continueReviewing();
    else if (action === "discard-close-fetch") discardAndCloseFetch();
    else if (action === "view-pending-detail") openPendingDetail(id);
    else if (action === "add-to-pipeline") addPendingToPipeline(id);
    else if (action === "open-client") { e.preventDefault(); openClientWorkspace(target.dataset.client); }
    else if (action === "toggle-client-doc") {
      const doc = target.dataset.doc;
      state.clientDocOpen = state.clientDocOpen === doc ? null : doc;
      renderClientWorkspace();
    }
    else if (action === "back-to-pipeline") setView("clients");
    else if (action === "add-my-task") addToMyTasks({ title: target.dataset.title, clientName: target.dataset.client, priority: target.dataset.priority, source: target.dataset.source, linkedOppId: target.dataset.linkedOpp || null });
    else if (action === "open-assign") openAssignModal({ title: target.dataset.title, clientName: target.dataset.client, priority: target.dataset.priority, source: target.dataset.source, reason: target.dataset.reason, linkedOppId: target.dataset.linkedOpp || null });
    else if (action === "close-task-assign") closeAssignModal();
    else if (action === "choose-different-owner") { state.chooseDifferentOwner = true; renderAssignModal(); }
    else if (action === "cancel-choose-owner") { state.chooseDifferentOwner = false; renderAssignModal(); }
    else if (action === "select-owner-override") confirmAssign(id);
    else if (action === "confirm-assign") confirmAssign(id);
    else if (action === "task-status") setTaskStatus(id, target.dataset.status);
    else if (action === "open-tasks-drawer") openTasksDrawer();
    else if (action === "close-tasks-drawer") closeTasksDrawer();
    else if (action === "toggle-task-detail") toggleTaskDetail(id);
    else if (action === "close-info") closeInfoModal();
    else if (action === "profile-item") openInfoModal(target.dataset.label);
    else if (action === "sign-out") openInfoModal("Sign Out");
    else if (action === "accept-opp") acceptOpportunity(id);
    else if (action === "escalate-opp") escalateOpportunity(id);
    else if (action === "advance-stage") advanceStage(id);
    else if (action === "quick-assign") assignFollowUp(id);
    else if (action === "quick-log-focus") document.getElementById("manualNotes")?.focus();
    else if (action === "disposition") dispositionOpportunity(id, target.dataset.disposition);
    else if (action === "log-mode") { state.logMode = target.dataset.mode; renderOppModal(); }
    else if (action === "save-manual-log") saveManualLog(id);
    else if (action === "extract-transcript") {
      const fileInput = document.getElementById("transcriptFile");
      const textArea = document.getElementById("transcriptText");
      const proc = document.getElementById("transcriptProcessing");
      const runExtract = text => {
        proc.innerHTML = `<div class="transcript-processing"><span class="spinner"></span> Extracting from transcript…</div>`;
        setTimeout(() => {
          state.transcriptExtracted = extractFromTranscript(text);
          renderOppModal();
        }, 1200);
      };
      if (fileInput.files && fileInput.files[0]) {
        const reader = new FileReader();
        reader.onload = ev => runExtract(String(ev.target.result || ""));
        reader.readAsText(fileInput.files[0]);
      } else {
        runExtract(textArea.value || "");
      }
    }
    else if (action === "save-transcript-log") saveTranscriptLog(id);
    else if (action === "toggle-collapse") {
      const wrap = document.getElementById(target.dataset.target);
      wrap.classList.toggle("open");
      wrap.querySelector(".collapsible__body").classList.toggle("hidden");
    }
  });

  window.addEventListener("hashchange", applyRouteFromHash);
  applyRouteFromHash();
});