/* budget.js — monthly budget page */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const CIRC = 2 * Math.PI * 84;
  const ALERT_ICONS = { safe: "circle-check", warning: "triangle-alert", exceeded: "siren", none: "target" };
  const ALERT_TITLES = { safe: "You are on track", warning: "Warning: 80% of budget used", exceeded: "Critical: budget exceeded", none: "No budget set" };

  async function load() {
    const month = $("monthPicker").value || APP.month;
    try {
      await APP.loadCategories();
      const data = await APP.api("/api/budget?month=" + month);
      render(data);
    } catch (e) { APP.toast(e.message, "error"); }
  }

  function render(data) {
    const b = data.budget;
    const state = b.status;
    $("budgetTitle").textContent = APP.monthLabel(b.month);
    $("budgetSub").textContent = b.carried_from
      ? "Using your " + APP.monthLabel(b.carried_from) + " budget (carried forward)"
      : b.budget ? "Budget set for this month" : "No budget saved yet";

    $("alertBox").innerHTML = '<div class="alert ' + (state === "safe" ? "" : state) + '">' + APP.icon(ALERT_ICONS[state]) +
      "<div><strong>" + ALERT_TITLES[state] + "</strong>" + APP.escape(b.message) +
      (b.daily_allowance != null && b.remaining > 0 ? " You can spend about " + APP.inr(b.daily_allowance) + " per day for the next " + b.days_left + " day" + (b.days_left === 1 ? "" : "s") + "." : "") +
      "</div></div>";

    const pct = b.percent || 0;
    const cls = state === "warning" || state === "exceeded" ? state : "";
    $("pctText").textContent = b.budget ? pct + "%" : "—";
    $("bigMeter").className = "meter lg " + cls;
    requestAnimationFrame(function () { $("bigMeter").firstElementChild.style.width = Math.min(pct, 100) + "%"; });
    $("maxLabel").textContent = b.budget ? APP.inr(b.budget) : "—";
    $("fBudget").textContent = b.budget ? APP.inr(b.budget) : "Not set";
    $("fSpent").textContent = APP.inr(b.spent);
    $("fRemainLabel").textContent = b.remaining < 0 ? "Over budget" : "Remaining";
    $("fRemain").textContent = b.budget ? APP.inr(Math.abs(b.remaining)) : "—";
    $("fRemain").style.color = b.remaining < 0 ? "var(--chili)" : "";

    const ring = $("ring");
    ring.setAttribute("class", "ring-fg " + cls);
    ring.style.strokeDasharray = CIRC;
    requestAnimationFrame(function () { ring.style.strokeDashoffset = CIRC * (1 - Math.min(pct, 100) / 100); });
    $("ringPct").textContent = b.budget ? Math.round(pct) + "%" : "—";
    $("ringSub").textContent = b.budget ? "of budget used" : "no budget";

    // form defaults
    $("bMonth").value = b.month;
    if (!$("bAmount").matches(":focus")) $("bAmount").value = b.budget ? Math.round(b.budget) : "";

    // category bars
    const cats = data.categories;
    $("catBars").innerHTML = cats.length ? cats.map(function (c) {
      const share = b.budget ? c.total / b.budget * 100 : c.percent;
      return '<div><div class="cat-bar-head"><span><i style="background:' + c.color + '"></i>' + APP.escape(c.category) + '</span><span class="muted"><strong class="num" style="color:var(--text)">' + APP.inr(c.total) + "</strong> · " +
        (b.budget ? Math.round(share) + "% of budget" : Math.round(c.percent) + "% of spending") + '</span></div><div class="mini-bar"><span style="width:' + Math.min(share, 100) + "%;background:" + c.color + '"></span></div></div>';
    }).join("") : '<p class="muted">No expenses in this month yet.</p>';

    // history
    const maxVal = Math.max.apply(null, data.history.map((h) => Math.max(h.total, h.budget)).concat([1]));
    $("history").innerHTML = data.history.slice().reverse().map(function (h) {
      const over = h.budget && h.total > h.budget;
      const pctUsed = h.budget ? Math.round(h.total / h.budget * 100) + "%" : "no budget";
      return '<div><div class="cat-bar-head"><span>' + h.label + '</span><span class="muted"><strong class="num" style="color:' + (over ? "var(--chili)" : "var(--text)") + '">' + APP.inr(h.total) + "</strong>" +
        (h.budget ? " of " + APP.inr(h.budget) : "") + " · " + pctUsed + '</span></div><div class="mini-bar"><span style="width:' + (h.total / maxVal * 100) + "%;background:" + (over ? "var(--chili)" : "var(--jade)") + '"></span></div></div>';
    }).join("");
  }

  document.addEventListener("DOMContentLoaded", function () {
    const params = new URLSearchParams(location.search);
    if (params.get("month")) $("monthPicker").value = params.get("month");
    $("monthPicker").addEventListener("change", load);
    $("quickAmounts").addEventListener("click", function (e) {
      const b = e.target.closest("button[data-v]");
      if (b) { $("bAmount").value = b.getAttribute("data-v"); $("bAmount").focus(); }
    });
    $("budgetForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      const form = this;
      const month = $("bMonth").value;
      const amount = $("bAmount").value;
      const errors = {};
      if (!/^\d{4}-\d{2}$/.test(month)) errors.month = "Please choose a valid month.";
      if (amount === "" || isNaN(Number(amount))) errors.amount = "Please enter a valid budget amount.";
      else if (Number(amount) <= 0) errors.amount = "Budget must be greater than ₹0.";
      if (Object.keys(errors).length) { APP.showErrors(form, errors); return; }
      APP.clearErrors(form);
      $("saveBudget").disabled = true;
      try {
        const res = await APP.api("/api/budget", { method: "POST", body: { month: month, amount: amount } });
        APP.toast("Budget of " + APP.inr(res.budget.budget) + " saved for " + APP.monthLabel(month) + ".");
        if (res.budget.status === "exceeded") APP.toast(res.budget.message, "warning");
        else if (res.budget.status === "warning") APP.toast(res.budget.message, "warning");
        $("monthPicker").value = month;
        await APP.refreshStatus();
        load();
      } catch (err) {
        if (err.errors && Object.keys(err.errors).length) APP.showErrors(form, err.errors);
        else APP.toast(err.message, "error");
      } finally { $("saveBudget").disabled = false; }
    });
    load();
  });
  document.addEventListener("expenses:changed", load);
})();
