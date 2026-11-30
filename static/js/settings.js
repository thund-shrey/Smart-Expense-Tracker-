/* settings.js — categories, theme and data tools */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const SWATCHES = ["#6366F1", "#06B6D4", "#84CC16", "#F43F5E", "#A855F7", "#22C55E", "#FB923C", "#3B82F6", "#D946EF", "#0D9488"];
  let color = SWATCHES[0];

  async function loadCategories() {
    await APP.loadCategories();
    $("catList").innerHTML = APP.categories.map(function (c) {
      return "<li>" + APP.catBadge(c.name) + '<span class="name">' + APP.escape(c.name) + "</span>" +
        '<span class="count">' + c.expense_count + "</span>" +
        (c.is_default ? '<span class="icon-btn plain sm" title="Built-in category" style="color:var(--faint);cursor:default">' + APP.icon("check") + "</span>"
          : '<button class="icon-btn plain sm" data-del="' + c.id + '" data-name="' + APP.escape(c.name) + '" aria-label="Delete ' + APP.escape(c.name) + '" style="color:var(--chili)">' + APP.icon("trash-2") + "</button>") +
        "</li>";
    }).join("");
  }

  function renderSwatches() {
    $("swatches").innerHTML = SWATCHES.map(function (c) {
      return '<button type="button" class="swatch' + (c === color ? " active" : "") + '" data-color="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>';
    }).join("");
  }

  function syncThemeSeg() {
    const theme = document.documentElement.getAttribute("data-theme");
    document.querySelectorAll("#themeSeg button").forEach((b) => b.classList.toggle("active", b.getAttribute("data-theme") === theme));
  }

  document.addEventListener("DOMContentLoaded", function () {
    loadCategories();
    renderSwatches();
    syncThemeSeg();

    $("swatches").addEventListener("click", function (e) {
      const s = e.target.closest(".swatch");
      if (s) { color = s.getAttribute("data-color"); renderSwatches(); }
    });
    $("catForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      const name = $("catName").value.trim();
      if (!name) { APP.showErrors(this, { name: "Category name cannot be empty." }); return; }
      try {
        const res = await APP.api("/api/categories", { method: "POST", body: { name: name, color: color } });
        APP.clearErrors(this);
        $("catName").value = "";
        APP.toast("Category “" + res.category.name + "” added.");
        color = SWATCHES[(SWATCHES.indexOf(color) + 1) % SWATCHES.length];
        renderSwatches();
        loadCategories();
      } catch (err) { APP.showErrors(this, { name: err.message }); }
    });
    $("catList").addEventListener("click", async function (e) {
      const btn = e.target.closest("[data-del]");
      if (!btn) return;
      const ok = await APP.confirm({
        title: "Delete “" + btn.getAttribute("data-name") + "”?",
        text: "Its expenses will be moved to Others, so no spending data is lost.",
        okText: "Delete category",
      });
      if (!ok) return;
      try {
        const res = await APP.api("/api/categories/" + btn.getAttribute("data-del"), { method: "DELETE" });
        APP.toast(res.message);
        loadCategories();
      } catch (err) { APP.toast(err.message, "error"); }
    });

    $("themeSeg").addEventListener("click", function (e) {
      const b = e.target.closest("button[data-theme]");
      if (b) APP.setTheme(b.getAttribute("data-theme"));
    });
    document.addEventListener("themechange", syncThemeSeg);

    $("demoBtn").addEventListener("click", async function () {
      this.disabled = true;
      try {
        const res = await APP.api("/api/demo-data", { method: "POST", body: {} });
        APP.toast(res.message);
        await APP.refreshStatus();
        loadCategories();
      } catch (err) { APP.toast(err.message, "error"); }
      this.disabled = false;
    });

    $("resetBtn").addEventListener("click", function () {
      $("resetInput").value = "";
      APP.clearErrors($("resetForm"));
      APP.openModal("resetModal");
    });
    $("resetForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      if ($("resetInput").value.trim() !== "DELETE") {
        APP.showErrors(this, { confirm: "Type DELETE in capital letters to confirm." });
        return;
      }
      try {
        const res = await APP.api("/api/reset", { method: "POST", body: { confirm: "DELETE" } });
        APP.closeModal("resetModal");
        APP.toast(res.message);
        await APP.refreshStatus();
        loadCategories();
      } catch (err) { APP.toast(err.message, "error"); }
    });
  });
})();
