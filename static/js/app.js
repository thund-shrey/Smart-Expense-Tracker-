/* =====================================================================
   app.js — shared code used by every page
   (icons, API calls, ₹ formatting, theme, toasts, modals,
    notifications, quick-add / edit expense form)
   ===================================================================== */

(function () {
  "use strict";

  const APP = window.APP || {};
  window.APP = APP;
  APP.charts = APP.charts || {};

  const PAYMENT_ICONS = { Cash: "banknote", UPI: "smartphone", Card: "credit-card", Other: "circle-ellipsis" };
  APP.PAYMENT_ICONS = PAYMENT_ICONS;

  // ------------------------------------------------------------------
  // Icons
  // ------------------------------------------------------------------
  function icon(name, extraClass) {
    const inner = (window.ICONS && window.ICONS[name]) || window.ICONS["tag"];
    return '<span class="ic ' + (extraClass || "") + '" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg></span>";
  }
  function renderIcons(root) {
    (root || document).querySelectorAll("i[data-icon]").forEach(function (el) {
      const wrapper = document.createElement("span");
      wrapper.innerHTML = icon(el.getAttribute("data-icon"));
      const node = wrapper.firstChild;
      if (el.id) node.id = el.id;
      el.replaceWith(node);
    });
  }
  APP.icon = icon;
  APP.renderIcons = renderIcons;

  // ------------------------------------------------------------------
  // Formatting helpers
  // ------------------------------------------------------------------
  const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const inrPaise = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  APP.inr = function (value, forceDecimals) {
    const n = Math.round((Number(value) || 0) * 100) / 100;
    if (forceDecimals || !Number.isInteger(n)) return inrPaise.format(n);
    return inrWhole.format(n);
  };
  APP.inrShort = function (value) {
    const n = Number(value) || 0;
    if (Math.abs(n) >= 100000) return "₹" + (n / 100000).toFixed(1).replace(/\.0$/, "") + "L";
    if (Math.abs(n) >= 1000) return "₹" + (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
    return "₹" + Math.round(n);
  };

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function parseISO(iso) {
    const p = String(iso).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2] || 1));
  }
  APP.parseISO = parseISO;
  APP.toISO = function (d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  };
  APP.fmtDate = function (iso, withYear) {
    const d = parseISO(iso);
    return d.getDate() + " " + MONTHS[d.getMonth()] + (withYear === false ? "" : " " + d.getFullYear());
  };
  APP.relDate = function (iso) {
    if (iso === APP.today) return "Today";
    const t = parseISO(APP.today); t.setDate(t.getDate() - 1);
    if (iso === APP.toISO(t)) return "Yesterday";
    const d = parseISO(iso);
    return d.getDate() + " " + MONTHS[d.getMonth()] + (d.getFullYear() !== parseISO(APP.today).getFullYear() ? " " + d.getFullYear() : "");
  };
  APP.monthLabel = function (ym, short) {
    const p = ym.split("-");
    return (short ? MONTHS : MONTHS_LONG)[Number(p[1]) - 1] + " " + p[0];
  };
  APP.shiftMonth = function (ym, offset) {
    const p = ym.split("-").map(Number);
    const idx = p[0] * 12 + (p[1] - 1) + offset;
    return Math.floor(idx / 12) + "-" + String((idx % 12) + 1).padStart(2, "0");
  };
  APP.escape = function (text) {
    return String(text == null ? "" : text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  APP.debounce = function (fn, wait) {
    let t;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, wait);
    };
  };

  // ------------------------------------------------------------------
  // API helper
  // ------------------------------------------------------------------
  APP.api = async function (url, options) {
    options = options || {};
    const init = { method: options.method || "GET", headers: {} };
    if (options.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(options.body);
    }
    let response, data;
    try {
      response = await fetch(url, init);
    } catch (e) {
      const err = new Error("Cannot reach the server. Is app.py still running?");
      err.errors = {};
      throw err;
    }
    try {
      data = await response.json();
    } catch (e) {
      data = { ok: false, message: "Unexpected server response." };
    }
    if (!response.ok || data.ok === false) {
      const err = new Error(data.message || "Request failed.");
      err.errors = data.errors || {};
      err.status = response.status;
      throw err;
    }
    return data;
  };

  // ------------------------------------------------------------------
  // Categories
  // ------------------------------------------------------------------
  APP.categories = [];
  APP.loadCategories = async function () {
    const data = await APP.api("/api/categories");
    APP.categories = data.categories;
    return APP.categories;
  };
  APP.catMeta = function (name) {
    const lower = String(name || "").toLowerCase();
    for (const c of APP.categories) {
      if (c.name.toLowerCase() === lower) return c;
    }
    return { name: name, color: "#64748B", icon: "tag" };
  };
  APP.catBadge = function (name) {
    const c = APP.catMeta(name);
    return '<span class="cat-badge" style="background:' + c.color + '1f;color:' + c.color + '">' + icon(c.icon) + "</span>";
  };
  APP.catChip = function (name) {
    const c = APP.catMeta(name);
    return '<span class="chip" style="background:' + c.color + '1a;color:color-mix(in srgb, ' + c.color + ' 72%, var(--text))"><i style="background:' + c.color + '"></i>' + APP.escape(c.name) + "</span>";
  };
  APP.payLabel = function (method) {
    return '<span class="pay">' + icon(PAYMENT_ICONS[method] || "circle-ellipsis") + APP.escape(method) + "</span>";
  };
  APP.fillCategorySelect = function (select, options) {
    options = options || {};
    const current = select.value;
    let html = options.allLabel ? '<option value="">' + options.allLabel + "</option>" : "";
    APP.categories.forEach(function (c) {
      html += '<option value="' + APP.escape(c.name) + '">' + APP.escape(c.name) + "</option>";
    });
    select.innerHTML = html;
    if (current) select.value = current;
  };

  // ------------------------------------------------------------------
  // Toasts
  // ------------------------------------------------------------------
  APP.toast = function (message, type) {
    type = type || "success";
    const box = document.getElementById("toasts");
    const el = document.createElement("div");
    el.className = "toast " + type;
    const ic = type === "error" ? "triangle-alert" : type === "warning" ? "siren" : type === "info" ? "info" : "circle-check";
    el.innerHTML = icon(ic) + "<div>" + APP.escape(message) + "</div>";
    box.appendChild(el);
    setTimeout(function () {
      el.classList.add("out");
      setTimeout(function () { el.remove(); }, 260);
    }, type === "warning" || type === "error" ? 5200 : 3200);
  };

  // Show a toast on the NEXT page (used when we redirect after saving)
  APP.flash = function (message, type) {
    try {
      const list = JSON.parse(sessionStorage.getItem("set-flash") || "[]");
      list.push({ message: message, type: type || "success" });
      sessionStorage.setItem("set-flash", JSON.stringify(list));
    } catch (e) {
      APP.toast(message, type);
    }
  };
  function showFlashes() {
    try {
      const list = JSON.parse(sessionStorage.getItem("set-flash") || "[]");
      sessionStorage.removeItem("set-flash");
      list.forEach(function (f) { APP.toast(f.message, f.type); });
    } catch (e) { /* storage unavailable */ }
  }

  // ------------------------------------------------------------------
  // Modals
  // ------------------------------------------------------------------
  let lastFocus = null;
  APP.openModal = function (id) {
    const m = document.getElementById(id);
    lastFocus = document.activeElement;
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    setTimeout(function () {
      const first = m.querySelector("input:not([type=hidden]), select, button:not([data-close])");
      if (first) first.focus();
    }, 60);
  };
  APP.closeModal = function (id) {
    const m = document.getElementById(id);
    m.classList.remove("open");
    m.setAttribute("aria-hidden", "true");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  document.addEventListener("click", function (e) {
    const closer = e.target.closest("[data-close]");
    if (closer) {
      const m = closer.closest(".modal-backdrop");
      if (m) APP.closeModal(m.id);
    }
    if (e.target.classList && e.target.classList.contains("modal-backdrop")) APP.closeModal(e.target.id);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      document.querySelectorAll(".modal-backdrop.open").forEach(function (m) { APP.closeModal(m.id); });
      document.getElementById("notifDropdown").classList.remove("open");
      document.body.classList.remove("nav-open");
    }
  });

  // Confirm dialog that returns a Promise<boolean>
  APP.confirm = function (opts) {
    return new Promise(function (resolve) {
      document.getElementById("confirmTitle").textContent = opts.title || "Are you sure?";
      document.getElementById("confirmText").textContent = opts.text || "This cannot be undone.";
      const ok = document.getElementById("confirmOk");
      ok.textContent = opts.okText || "Delete";
      const modal = document.getElementById("confirmModal");
      let done = false;
      function finish(result) {
        if (done) return;
        done = true;
        ok.removeEventListener("click", onOk);
        observer.disconnect();
        APP.closeModal("confirmModal");
        resolve(result);
      }
      function onOk() { finish(true); }
      ok.addEventListener("click", onOk);
      const observer = new MutationObserver(function () {
        if (!modal.classList.contains("open")) finish(false);
      });
      observer.observe(modal, { attributes: true, attributeFilter: ["class"] });
      APP.openModal("confirmModal");
      setTimeout(function () { ok.focus(); }, 80);
    });
  };

  // ------------------------------------------------------------------
  // Form error helpers
  // ------------------------------------------------------------------
  APP.clearErrors = function (form) {
    form.querySelectorAll(".field.invalid").forEach(function (f) { f.classList.remove("invalid"); });
  };
  APP.showErrors = function (form, errors) {
    APP.clearErrors(form);
    let first = null;
    Object.keys(errors || {}).forEach(function (key) {
      const field = form.querySelector('[data-field="' + key + '"]');
      if (!field) return;
      field.classList.add("invalid");
      const box = field.querySelector(".error");
      if (box) box.textContent = errors[key];
      if (!first) first = field;
    });
    if (first) {
      const input = first.querySelector("input:not([type=hidden]), select, textarea, button");
      if (input) input.focus();
    }
  };

  document.addEventListener("input", function (e) {
    const field = e.target.closest && e.target.closest(".field.invalid");
    if (field) field.classList.remove("invalid");
  });
  document.addEventListener("click", function (e) {
    const field = e.target.closest && e.target.closest(".field.invalid");
    if (field && e.target.closest("button")) field.classList.remove("invalid");
  });

  // Same rules as the Python validation, so users get instant feedback
  APP.validateExpense = function (data) {
    const errors = {};
    const amount = Number(data.amount);
    if (data.amount === "" || data.amount === null || isNaN(amount)) errors.amount = "Please enter a valid amount.";
    else if (amount <= 0) errors.amount = "Amount must be greater than ₹0.";
    else if (amount > 1000000) errors.amount = "Amount cannot be more than ₹10,00,000.";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date || "")) errors.date = "Please enter a valid date.";
    else {
      const d = parseISO(data.date);
      if (APP.toISO(d) !== data.date) errors.date = "Please enter a valid date.";
      else if (data.date > APP.today) errors.date = "Date cannot be in the future.";
      else if (d.getFullYear() < 2000) errors.date = "Date is too old.";
    }
    const desc = String(data.description || "").trim();
    if (!desc) errors.description = "Description cannot be empty.";
    else if (desc.length > 120) errors.description = "Description must be under 120 characters.";
    if (!data.category) errors.category = "Please choose a category.";
    return errors;
  };

  // ------------------------------------------------------------------
  // Theme (light / dark)
  // ------------------------------------------------------------------
  function currentTheme() { return document.documentElement.getAttribute("data-theme") || "light"; }
  function updateThemeIcon() {
    const btn = document.getElementById("themeBtn");
    btn.innerHTML = icon(currentTheme() === "dark" ? "sun" : "moon");
    btn.setAttribute("aria-label", currentTheme() === "dark" ? "Switch to light mode" : "Switch to dark mode");
  }
  APP.cssVar = function (name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  };
  APP.applyChartDefaults = function () {
    if (!window.Chart) return;
    Chart.defaults.font.family = '"Instrument Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = APP.cssVar("--muted");
    Chart.defaults.borderColor = APP.cssVar("--line");
    Chart.defaults.plugins.tooltip.backgroundColor = currentTheme() === "dark" ? "#1A3336" : "#0C2B2E";
    Chart.defaults.plugins.tooltip.padding = 10;
    Chart.defaults.plugins.tooltip.cornerRadius = 10;
    Chart.defaults.plugins.tooltip.titleFont = { weight: "600" };
    Chart.defaults.plugins.tooltip.displayColors = false;
    Chart.defaults.plugins.legend.display = false;
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation.duration = 700;
  };
  APP.setTheme = function (theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try { localStorage.setItem("set-theme", theme); } catch (e) { /* storage unavailable */ }
    updateThemeIcon();
    APP.applyChartDefaults();
    document.dispatchEvent(new CustomEvent("themechange"));
  };
  // Helper so every page builds charts the same way and they repaint on theme change
  APP.makeChart = function (key, canvas, config) {
    if (APP.charts[key]) APP.charts[key].destroy();
    APP.charts[key] = new Chart(canvas, config);
    return APP.charts[key];
  };

  // ------------------------------------------------------------------
  // Notifications + sidebar budget widget
  // ------------------------------------------------------------------
  APP.refreshStatus = async function () {
    try {
      const data = await APP.api("/api/notifications");
      const b = data.budget;
      const pct = document.getElementById("sideBudgetPct");
      const meter = document.getElementById("sideBudgetMeter");
      const note = document.getElementById("sideBudgetNote");
      meter.className = "meter " + (b.status === "warning" || b.status === "exceeded" ? b.status : "");
      if (b.status === "none") {
        pct.textContent = "No budget";
        meter.firstElementChild.style.width = "0%";
        note.textContent = APP.inr(b.spent) + " spent · set a budget";
      } else {
        pct.textContent = Math.round(b.percent) + "%";
        meter.firstElementChild.style.width = Math.min(b.percent, 100) + "%";
        note.textContent = b.remaining >= 0
          ? APP.inr(b.remaining) + " left of " + APP.inr(b.budget)
          : APP.inr(-b.remaining) + " over budget";
      }

      const list = document.getElementById("notifList");
      const dot = document.getElementById("notifDot");
      const notes = data.notifications;
      document.getElementById("notifCount").textContent = notes.length ? notes.length + " new" : "";
      if (!notes.length) {
        list.innerHTML = '<div class="empty" style="padding:24px 10px"><p style="margin:0">You are all caught up.</p></div>';
        dot.classList.add("hidden");
      } else {
        list.innerHTML = notes.map(function (n) {
          return '<div class="note ' + n.level + '"><div class="n-icon">' + icon(n.icon) + "</div><div><h4>" +
            APP.escape(n.title) + "</h4><p>" + APP.escape(n.message) + "</p></div></div>";
        }).join("");
        const levels = notes.map(function (n) { return n.level; });
        dot.className = "dot " + (levels.indexOf("danger") >= 0 ? "" : levels.indexOf("warning") >= 0 ? "warning" : "info");
      }
      APP.lastBudget = b;
      return data;
    } catch (e) {
      return null;
    }
  };

  // Show a pop-up warning when an expense pushes the budget past 80% / 100%
  APP.budgetAlert = function (before, after, onNextPage) {
    if (!after || after.status === "none") return;
    const show = onNextPage ? APP.flash : APP.toast;
    const was = before ? before.status : "safe";
    if (after.status === "exceeded" && was !== "exceeded") {
      show("Budget exceeded! You are " + APP.inr(-after.remaining) + " over your monthly budget.", "warning");
    } else if (after.status === "warning" && was === "safe") {
      show("Heads up: you have used " + Math.round(after.percent) + "% of your monthly budget.", "warning");
    }
  };

  // ------------------------------------------------------------------
  // Expense modal (Quick add + Edit)
  // ------------------------------------------------------------------
  const form = document.getElementById("expenseForm");
  let categoryTouched = false;

  function setPayment(container, hidden, value) {
    hidden.value = value;
    container.querySelectorAll("button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-value") === value);
    });
  }
  APP.setPayment = setPayment;

  APP.attachSuggest = function (descInput, onSuggest) {
    const run = APP.debounce(async function () {
      const text = descInput.value.trim();
      if (text.length < 2) { onSuggest(null); return; }
      try {
        const data = await APP.api("/api/suggest?description=" + encodeURIComponent(text));
        onSuggest(data.category ? data : null);
      } catch (e) { onSuggest(null); }
    }, 250);
    descInput.addEventListener("input", run);
    return run;
  };

  APP.openExpenseModal = async function (expense, defaults) {
    defaults = defaults || {};
    if (!APP.categories.length) await APP.loadCategories();
    APP.fillCategorySelect(form.category);
    APP.clearErrors(form);
    form.reset();
    categoryTouched = !!expense;
    const sugg = document.getElementById("m-suggestion");
    sugg.classList.remove("show");
    const payBox = document.getElementById("m-payment");
    if (expense) {
      document.getElementById("expenseModalTitle").textContent = "Edit expense";
      document.getElementById("expenseModalSub").textContent = "Update the details and save.";
      document.getElementById("expenseSubmit").textContent = "Save changes";
      form.expense_id.value = expense.id;
      form.amount.value = expense.amount;
      form.description.value = expense.description;
      form.category.value = expense.category;
      form.date.value = expense.date;
      setPayment(payBox, form.payment_method, expense.payment_method);
    } else {
      document.getElementById("expenseModalTitle").textContent = "Quick add";
      document.getElementById("expenseModalSub").textContent = "Type a description and we'll pick the category for you.";
      document.getElementById("expenseSubmit").textContent = "Add expense";
      form.expense_id.value = "";
      form.date.value = defaults.date || APP.today;
      form.category.value = "Others";
      setPayment(payBox, form.payment_method, "UPI");
    }
    APP.openModal("expenseModal");
  };

  if (form) {
    document.getElementById("m-payment").addEventListener("click", function (e) {
      const b = e.target.closest("button[data-value]");
      if (b) setPayment(this, form.payment_method, b.getAttribute("data-value"));
    });
    form.category.addEventListener("change", function () { categoryTouched = true; });
    APP.attachSuggest(form.description, function (s) {
      const box = document.getElementById("m-suggestion");
      if (!s) { box.classList.remove("show"); return; }
      if (!categoryTouched) form.category.value = s.category;
      box.querySelector(".sugg-text").innerHTML = "Suggested <strong>" + APP.escape(s.category) + "</strong> because you typed “" + APP.escape(s.keyword) + "”." +
        (categoryTouched && form.category.value !== s.category ? ' <a href="#" id="m-use-sugg" class="card-link">Use it</a>' : "");
      box.classList.add("show");
      const use = document.getElementById("m-use-sugg");
      if (use) use.addEventListener("click", function (ev) { ev.preventDefault(); form.category.value = s.category; box.querySelector("a").remove(); });
    });

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      const data = {
        amount: form.amount.value,
        description: form.description.value.trim(),
        category: form.category.value,
        date: form.date.value,
        payment_method: form.payment_method.value,
      };
      const errors = APP.validateExpense(data);
      if (Object.keys(errors).length) { APP.showErrors(form, errors); return; }
      const btn = document.getElementById("expenseSubmit");
      btn.disabled = true;
      const id = form.expense_id.value;
      const before = APP.lastBudget;
      try {
        const res = await APP.api(id ? "/api/expenses/" + id : "/api/expenses", { method: id ? "PUT" : "POST", body: data });
        APP.closeModal("expenseModal");
        APP.toast(id ? "Expense updated." : "Added " + APP.inr(res.expense.amount) + " for " + res.expense.description + ".");
        await APP.refreshStatus();
        if (res.expense.date.slice(0, 7) === APP.month) APP.budgetAlert(before, res.budget);
        document.dispatchEvent(new CustomEvent("expenses:changed"));
      } catch (err) {
        if (err.errors && Object.keys(err.errors).length) APP.showErrors(form, err.errors);
        else APP.toast(err.message, "error");
      } finally {
        btn.disabled = false;
      }
    });
  }

  // Delete with confirmation (used by several pages)
  APP.deleteExpense = async function (expense) {
    const ok = await APP.confirm({
      title: "Delete this expense?",
      text: "“" + expense.description + "” (" + APP.inr(expense.amount) + " on " + APP.fmtDate(expense.date) + ") will be removed permanently.",
      okText: "Delete expense",
    });
    if (!ok) return false;
    try {
      await APP.api("/api/expenses/" + expense.id, { method: "DELETE" });
      APP.toast("Expense deleted.");
      await APP.refreshStatus();
      document.dispatchEvent(new CustomEvent("expenses:changed"));
      return true;
    } catch (err) {
      APP.toast(err.message, "error");
      return false;
    }
  };

  // ------------------------------------------------------------------
  // Page chrome: sidebar, topbar, dropdown, FAB
  // ------------------------------------------------------------------
  document.addEventListener("DOMContentLoaded", function () {
    renderIcons();
    updateThemeIcon();
    APP.applyChartDefaults();

    const t = parseISO(APP.today);
    document.getElementById("todayLabel").textContent = DAYS[t.getDay()] + ", " + t.getDate() + " " + MONTHS_LONG[t.getMonth()] + " " + t.getFullYear();

    document.getElementById("themeBtn").addEventListener("click", function () {
      APP.setTheme(currentTheme() === "dark" ? "light" : "dark");
    });
    document.getElementById("menuBtn").addEventListener("click", function () { document.body.classList.add("nav-open"); });
    document.getElementById("overlay").addEventListener("click", function () { document.body.classList.remove("nav-open"); });

    const dd = document.getElementById("notifDropdown");
    document.getElementById("notifBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      dd.classList.toggle("open");
    });
    document.addEventListener("click", function (e) { if (!dd.contains(e.target)) dd.classList.remove("open"); });

    const topbar = document.getElementById("topbar");
    window.addEventListener("scroll", function () { topbar.classList.toggle("scrolled", window.scrollY > 4); }, { passive: true });

    const fab = document.getElementById("fab");
    if (fab) {
      document.getElementById("toasts").classList.add("lift");
      fab.addEventListener("click", function () { APP.openExpenseModal(); });
    }
    // Keyboard shortcut: press "n" to quick-add
    document.addEventListener("keydown", function (e) {
      const tag = (e.target.tagName || "").toLowerCase();
      if (e.key === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && tag !== "input" && tag !== "textarea" && tag !== "select" && fab &&
          !document.querySelector(".modal-backdrop.open")) {
        e.preventDefault();
        APP.openExpenseModal();
      }
    });

    APP.loadCategories().catch(function () {});
    APP.refreshStatus();
    showFlashes();
  });
})();
