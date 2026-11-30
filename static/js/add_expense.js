/* add_expense.js — the full Add Expense page */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const SWATCHES = ["#6366F1", "#06B6D4", "#84CC16", "#F43F5E", "#A855F7", "#22C55E", "#FB923C", "#3B82F6", "#D946EF", "#0D9488"];
  let form, categoryTouched = false, suggested = null, budget = null, chosenColor = SWATCHES[0];

  function renderPicker() {
    const current = form.category.value;
    let html = "";
    APP.categories.forEach(function (c) {
      const active = c.name === current ? " active" : "";
      const sug = suggested && suggested.category === c.name && c.name !== current ? " suggested" : "";
      html += '<button type="button" class="cat-option' + active + sug + '" data-name="' + APP.escape(c.name) + '" style="--cat-color:' + c.color + '">' +
        APP.catBadge(c.name) + "<span>" + APP.escape(c.name) + "</span></button>";
    });
    html += '<button type="button" class="cat-option add" id="newCat"><span class="cat-badge" style="background:var(--surface-2);color:var(--muted)">' + APP.icon("plus") + "</span><span>New</span></button>";
    $("catPicker").innerHTML = html;
  }

  function selectCategory(name, byUser) {
    form.category.value = name;
    if (byUser) categoryTouched = true;
    renderPicker();
    updatePreview();
  }

  function updatePreview() {
    const amount = Number(form.amount.value) || 0;
    $("pvAmount").textContent = APP.inr(amount);
    $("pvDesc").textContent = form.description.value.trim() || "—";
    $("pvDate").textContent = form.date.value ? APP.fmtDate(form.date.value) : "—";
    $("pvPay").textContent = form.payment_method.value;
    $("pvCat").innerHTML = form.category.value
      ? APP.catBadge(form.category.value) + "<strong>" + APP.escape(form.category.value) + "</strong>"
      : '<span class="muted">Pick a category</span>';
    $("charCount").textContent = form.description.value.length;
    renderImpact(amount);
  }

  function renderImpact(amount) {
    const box = $("impact");
    if (!budget) return;
    const sameMonth = (form.date.value || APP.today).slice(0, 7) === budget.month;
    if (budget.status === "none") {
      box.innerHTML = '<div class="alert none">' + APP.icon("target") + '<div>No budget set for this month. <a class="card-link" href="/budget">Set a budget</a> to see how each expense affects it.</div></div>';
      return;
    }
    const after = budget.spent + (sameMonth ? amount : 0);
    const pct = after / budget.budget * 100;
    const state = pct > 100 ? "exceeded" : pct >= 80 ? "warning" : "safe";
    const left = budget.budget - after;
    let message = "";
    if (!sameMonth) message = "This expense is for another month, so this month's budget does not change.";
    else if (state === "exceeded") message = "This will put you " + APP.inr(-left) + " over budget.";
    else if (state === "warning") message = "You will have used " + Math.round(pct) + "% of your budget.";
    else message = APP.inr(left) + " will still be left this month.";
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:8px"><span class="muted">After saving</span><strong class="num">' + Math.round(pct) + "% used</strong></div>" +
      '<div class="meter lg ' + (state === "safe" ? "" : state) + '"><span style="width:' + Math.min(pct, 100) + '%"></span></div>' +
      '<div class="thresholds"><span>₹0</span><span>80%</span><span>' + APP.inr(budget.budget) + "</span></div>" +
      '<div class="alert ' + (state === "safe" ? "" : state) + '" style="margin-top:14px">' + APP.icon(state === "safe" ? "circle-check" : state === "warning" ? "triangle-alert" : "siren") + "<div>" + message + "</div></div>";
  }

  async function loadBudget() {
    try {
      const data = await APP.api("/api/budget?month=" + APP.month);
      budget = data.budget;
      $("impactSub").textContent = APP.monthLabel(APP.month) + " · " + (budget.budget ? APP.inr(budget.spent) + " spent so far" : "no budget");
      updatePreview();
    } catch (e) { $("impact").innerHTML = '<p class="muted">' + APP.escape(e.message) + "</p>"; }
  }

  function collect() {
    return {
      amount: form.amount.value,
      description: form.description.value.trim(),
      category: form.category.value,
      date: form.date.value,
      payment_method: form.payment_method.value,
    };
  }

  async function save(addAnother) {
    const data = collect();
    const errors = APP.validateExpense(data);
    if (Object.keys(errors).length) { APP.showErrors(form, errors); return; }
    APP.clearErrors(form);
    $("saveBtn").disabled = $("saveAnother").disabled = true;
    const before = APP.lastBudget;
    try {
      const res = await APP.api("/api/expenses", { method: "POST", body: data });
      const savedMsg = "Saved " + APP.inr(res.expense.amount) + " for " + res.expense.description + ".";
      const thisMonth = res.expense.date.slice(0, 7) === APP.month;
      if (addAnother) {
        APP.toast(savedMsg);
        await APP.refreshStatus();
        if (thisMonth) APP.budgetAlert(before, res.budget);
        const keepDate = form.date.value, keepPay = form.payment_method.value;
        resetForm();
        form.date.value = keepDate;
        APP.setPayment($("payment"), form.payment_method, keepPay);
        await loadBudget();
        form.amount.focus();
      } else {
        APP.flash(savedMsg);
        if (thisMonth) APP.budgetAlert(before, res.budget, true);
        window.location.href = "/expenses";
      }
    } catch (err) {
      if (err.errors && Object.keys(err.errors).length) APP.showErrors(form, err.errors);
      else APP.toast(err.message, "error");
    } finally {
      $("saveBtn").disabled = $("saveAnother").disabled = false;
    }
  }

  function resetForm() {
    form.amount.value = "";
    form.description.value = "";
    form.date.value = APP.today;
    form.category.value = "";
    categoryTouched = false;
    suggested = null;
    $("suggestion").classList.remove("show");
    APP.setPayment($("payment"), form.payment_method, "UPI");
    APP.clearErrors(form);
    renderPicker();
    updatePreview();
  }

  // ----- custom category modal -----
  function openCatModal() {
    const f = $("catForm");
    f.reset();
    APP.clearErrors(f);
    chosenColor = SWATCHES[APP.categories.length % SWATCHES.length];
    $("swatches").innerHTML = SWATCHES.map(function (c) {
      return '<button type="button" class="swatch' + (c === chosenColor ? " active" : "") + '" data-color="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>';
    }).join("");
    APP.openModal("catModal");
  }

  document.addEventListener("DOMContentLoaded", async function () {
    form = $("addForm");
    await APP.loadCategories();
    renderPicker();
    updatePreview();
    loadBudget();

    $("catPicker").addEventListener("click", function (e) {
      const opt = e.target.closest(".cat-option");
      if (!opt) return;
      if (opt.id === "newCat") { openCatModal(); return; }
      selectCategory(opt.getAttribute("data-name"), true);
      APP.clearErrors(form);
    });
    $("payment").addEventListener("click", function (e) {
      const b = e.target.closest("button[data-value]");
      if (b) { APP.setPayment(this, form.payment_method, b.getAttribute("data-value")); updatePreview(); }
    });
    ["amount", "date"].forEach(function (name) { form[name].addEventListener("input", updatePreview); });
    form.description.addEventListener("input", updatePreview);

    APP.attachSuggest(form.description, function (s) {
      suggested = s;
      const box = $("suggestion");
      if (!s) { box.classList.remove("show"); renderPicker(); return; }
      if (!categoryTouched) {
        form.category.value = s.category;
        box.querySelector(".sugg-text").innerHTML = "Picked <strong>" + APP.escape(s.category) + "</strong> because you typed “" + APP.escape(s.keyword) + "”. Tap another category to change it.";
      } else if (form.category.value !== s.category) {
        box.querySelector(".sugg-text").innerHTML = "This looks like <strong>" + APP.escape(s.category) + '</strong>. <a href="#" class="card-link" id="useSugg">Use ' + APP.escape(s.category) + "</a>";
      } else {
        box.querySelector(".sugg-text").innerHTML = "<strong>" + APP.escape(s.category) + "</strong> matches your description.";
      }
      box.classList.add("show");
      renderPicker();
      updatePreview();
    });
    $("suggestion").addEventListener("click", function (e) {
      if (e.target.id === "useSugg") { e.preventDefault(); selectCategory(suggested.category, true); this.classList.remove("show"); }
    });

    form.addEventListener("submit", function (e) { e.preventDefault(); save(false); });
    $("saveAnother").addEventListener("click", function () { save(true); });
    form.addEventListener("reset", function () { setTimeout(resetForm, 0); });

    $("swatches").addEventListener("click", function (e) {
      const s = e.target.closest(".swatch");
      if (!s) return;
      chosenColor = s.getAttribute("data-color");
      this.querySelectorAll(".swatch").forEach((x) => x.classList.toggle("active", x === s));
    });
    $("catForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      const name = $("catName").value.trim();
      if (!name) { APP.showErrors(this, { name: "Category name cannot be empty." }); return; }
      try {
        const res = await APP.api("/api/categories", { method: "POST", body: { name: name, color: chosenColor } });
        await APP.loadCategories();
        APP.closeModal("catModal");
        selectCategory(res.category.name, true);
        APP.toast("Category “" + res.category.name + "” created.");
      } catch (err) {
        APP.showErrors(this, { name: err.message });
      }
    });
  });
})();
