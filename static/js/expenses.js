/* expenses.js — list, search, filter, sort, edit, delete, export */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const PAGE_SIZE = 15;
  let expenses = [];
  let page = 1;

  const FIELDS = { search: "search", month: "fMonth", category: "fCategory", payment: "fPayment", start: "fStart", end: "fEnd", sort: "fSort" };
  const LABELS = { search: "Search", month: "Month", category: "Category", payment: "Payment", start: "From", end: "To" };

  function readFilters() {
    const f = {};
    Object.keys(FIELDS).forEach(function (k) { f[k] = $(FIELDS[k]).value.trim(); });
    return f;
  }
  function queryString(f) {
    const params = new URLSearchParams();
    Object.keys(f).forEach(function (k) { if (f[k] && !(k === "sort" && f[k] === "date_desc")) params.set(k, f[k]); });
    return params.toString();
  }

  async function load() {
    const f = readFilters();
    if (f.start && f.end && f.start > f.end) {
      APP.toast("“From date” must be before “To date”.", "error");
      return;
    }
    const qs = queryString(f);
    history.replaceState(null, "", "/expenses" + (qs ? "?" + qs : ""));
    $("exportBtn").href = "/export/csv" + (qs ? "?" + qs : "");
    try {
      const data = await APP.api("/api/expenses" + (qs ? "?" + qs : ""));
      expenses = data.expenses;
      $("resCount").textContent = data.count;
      $("resTotal").textContent = APP.inr(data.total);
      renderPills(f);
      render();
    } catch (e) {
      APP.toast(e.message, "error");
    }
  }

  function renderPills(f) {
    let html = "";
    let any = false;
    Object.keys(LABELS).forEach(function (k) {
      if (!f[k]) return;
      any = true;
      let value = f[k];
      if (k === "month") value = APP.monthLabel(value, true);
      if (k === "start" || k === "end") value = APP.fmtDate(value);
      html += '<button class="filter-pill" data-clear="' + k + '">' + LABELS[k] + ": " + APP.escape(value) + APP.icon("x") + "</button>";
    });
    $("activeFilters").innerHTML = html;
    $("clearFilters").classList.toggle("hidden", !any);
  }

  function render() {
    const pages = Math.max(1, Math.ceil(expenses.length / PAGE_SIZE));
    if (page > pages) page = pages;
    const slice = expenses.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    const tbody = $("tbody");
    const empty = $("emptyBox");

    if (!expenses.length) {
      tbody.innerHTML = "";
      $("mList").innerHTML = "";
      const filtered = !$("clearFilters").classList.contains("hidden");
      empty.innerHTML = '<div class="card empty"><div class="empty-icon">' + APP.icon(filtered ? "search" : "inbox") + "</div><h3>" +
        (filtered ? "No expenses match these filters" : "No expenses yet") + "</h3><p>" +
        (filtered ? "Try a different search or clear the filters." : "Add your first expense and it will appear here.") + "</p>" +
        (filtered ? '<button class="btn btn-ghost" id="emptyClear">Clear filters</button>' : '<a class="btn btn-primary" href="/add">Add expense</a>') + "</div>";
      $("pager").classList.add("hidden");
      document.querySelector(".table-wrap").classList.add("hidden");
      const ec = $("emptyClear");
      if (ec) ec.addEventListener("click", clearAll);
      return;
    }
    empty.innerHTML = "";
    document.querySelector(".table-wrap").classList.remove("hidden");
    $("pager").classList.toggle("hidden", pages <= 1);

    tbody.innerHTML = slice.map(function (e) {
      return '<tr data-id="' + e.id + '">' +
        '<td class="date">' + APP.fmtDate(e.date) + "</td>" +
        '<td class="desc" title="' + APP.escape(e.description) + '">' + APP.escape(e.description) + "</td>" +
        "<td>" + APP.catChip(e.category) + "</td>" +
        "<td>" + APP.payLabel(e.payment_method) + "</td>" +
        '<td class="amt num">' + APP.inr(e.amount) + "</td>" +
        '<td class="actions"><button class="icon-btn plain sm" data-edit="' + e.id + '" aria-label="Edit">' + APP.icon("pencil") + "</button>" +
        '<button class="icon-btn plain sm" data-delete="' + e.id + '" aria-label="Delete" style="color:var(--chili)">' + APP.icon("trash-2") + "</button></td></tr>";
    }).join("");

    $("mList").innerHTML = slice.map(function (e) {
      return '<div class="m-item">' + APP.catBadge(e.category) +
        '<div class="tx-main"><div class="tx-title">' + APP.escape(e.description) + '</div><div class="tx-meta">' + APP.escape(e.category) + " · " + APP.relDate(e.date) + " · " + APP.escape(e.payment_method) + "</div></div>" +
        '<div class="m-right"><span class="tx-amt num">' + APP.inr(e.amount) + '</span><span class="m-actions">' +
        '<button class="icon-btn plain sm" data-edit="' + e.id + '" aria-label="Edit">' + APP.icon("pencil") + "</button>" +
        '<button class="icon-btn plain sm" data-delete="' + e.id + '" aria-label="Delete" style="color:var(--chili)">' + APP.icon("trash-2") + "</button></span></div></div>";
    }).join("");

    const from = (page - 1) * PAGE_SIZE + 1;
    $("pageInfo").textContent = "Showing " + from + "–" + (from + slice.length - 1) + " of " + expenses.length;
    $("prevPage").disabled = page <= 1;
    $("nextPage").disabled = page >= pages;

    // Sorted column indicator
    const sort = $("fSort").value;
    document.querySelectorAll("th.sortable").forEach(function (th) {
      th.classList.toggle("sorted", sort.indexOf(th.getAttribute("data-sort")) === 0);
    });
  }

  function findExpense(id) {
    return expenses.find(function (e) { return String(e.id) === String(id); });
  }

  function clearAll() {
    Object.keys(FIELDS).forEach(function (k) { $(FIELDS[k]).value = k === "sort" ? "date_desc" : ""; });
    page = 1;
    load();
  }

  document.addEventListener("DOMContentLoaded", async function () {
    await APP.loadCategories();
    APP.fillCategorySelect($("fCategory"), { allLabel: "All categories" });

    // Pre-fill filters from the URL, e.g. /expenses?category=Food&month=2026-11
    const params = new URLSearchParams(location.search);
    Object.keys(FIELDS).forEach(function (k) { if (params.get(k)) $(FIELDS[k]).value = params.get(k); });

    const reload = function () { page = 1; load(); };
    $("search").addEventListener("input", APP.debounce(reload, 250));
    ["fMonth", "fCategory", "fPayment", "fStart", "fEnd", "fSort"].forEach(function (id) { $(id).addEventListener("change", reload); });
    $("clearFilters").addEventListener("click", clearAll);
    $("activeFilters").addEventListener("click", function (e) {
      const pill = e.target.closest("[data-clear]");
      if (!pill) return;
      $(FIELDS[pill.getAttribute("data-clear")]).value = "";
      reload();
    });
    $("toggleFilters").addEventListener("click", function () {
      const box = $("filters");
      box.classList.toggle("hidden");
      this.setAttribute("aria-expanded", String(!box.classList.contains("hidden")));
    });
    document.querySelectorAll("th.sortable").forEach(function (th) {
      th.addEventListener("click", function () {
        const key = th.getAttribute("data-sort");
        const sel = $("fSort");
        sel.value = sel.value === key + "_desc" ? key + "_asc" : key + "_desc";
        reload();
      });
    });
    $("prevPage").addEventListener("click", function () { page--; render(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    $("nextPage").addEventListener("click", function () { page++; render(); window.scrollTo({ top: 0, behavior: "smooth" }); });

    document.addEventListener("click", function (e) {
      const edit = e.target.closest("[data-edit]");
      const del = e.target.closest("[data-delete]");
      if (edit) APP.openExpenseModal(findExpense(edit.getAttribute("data-edit")));
      if (del) APP.deleteExpense(findExpense(del.getAttribute("data-delete")));
    });

    // Hide filters by default on phones
    if (window.innerWidth < 640) $("filters").classList.add("hidden");
    load();
  });
  document.addEventListener("expenses:changed", load);
})();
