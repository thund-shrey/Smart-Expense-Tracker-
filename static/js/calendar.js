/* calendar.js — calendar-based expense history */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let month = APP.month;
  let selected = APP.today;
  let data = null;

  async function load() {
    $("nextMonth").disabled = month >= APP.month;
    try {
      await APP.loadCategories();
      data = await APP.api("/api/calendar?month=" + month);
      render();
      if (selected && selected.slice(0, 7) === month) loadDay(selected);
    } catch (e) { APP.toast(e.message, "error"); }
  }

  function render() {
    $("calTitle").textContent = data.month_label;
    $("calTotal").textContent = APP.inr(data.total);
    $("targetNote").textContent = data.daily_target ? "Red = above daily budget of " + APP.inr(Math.round(data.daily_target)) : "";
    let html = "";
    for (let i = 0; i < data.first_weekday; i++) html += '<div class="cal-day empty-day" aria-hidden="true"></div>';
    data.days.forEach(function (d) {
      const intensity = data.highest ? d.total / data.highest : 0;
      const future = d.date > data.today;
      const cls = ["cal-day"];
      if (d.date === data.today) cls.push("today");
      if (d.date === selected) cls.push("selected");
      if (future) cls.push("future");
      if (data.daily_target && d.total > data.daily_target) cls.push("over");
      const label = APP.fmtDate(d.date) + ": " + (d.total ? APP.inr(d.total) + ", " + d.count + " expenses" : "no expenses");
      html += '<button class="' + cls.join(" ") + '" data-date="' + d.date + '" aria-label="' + label + '"' + (future ? " disabled" : "") + ">" +
        '<span class="heat" style="opacity:' + (d.total ? (0.08 + intensity * 0.32).toFixed(2) : 0) + '"></span>' +
        '<span class="d">' + d.day + "</span>" +
        '<span class="t num">' + (d.total ? APP.inrShort(d.total) : "") + "</span></button>";
    });
    $("calGrid").innerHTML = html;
  }

  async function loadDay(date) {
    selected = date;
    document.querySelectorAll(".cal-day.selected").forEach((el) => el.classList.remove("selected"));
    const cell = document.querySelector('.cal-day[data-date="' + date + '"]');
    if (cell) cell.classList.add("selected");
    const d = APP.parseISO(date);
    $("dayTitle").textContent = d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
    $("addForDay").classList.remove("hidden");
    try {
      const res = await APP.api("/api/expenses?date=" + date + "&sort=amount_desc");
      $("daySub").textContent = res.count ? res.count + " expense" + (res.count === 1 ? "" : "s") + " · " + APP.inr(res.total) : "No expenses on this day";
      $("dayList").innerHTML = res.count ? res.expenses.map(function (e) {
        return '<li class="tx">' + APP.catBadge(e.category) + '<div class="tx-main"><div class="tx-title">' + APP.escape(e.description) +
          '</div><div class="tx-meta">' + APP.escape(e.category) + " · " + APP.escape(e.payment_method) + '</div></div><div class="tx-amt num">' + APP.inr(e.amount) + "</div>" +
          '<button class="icon-btn plain sm" data-edit="' + e.id + '" aria-label="Edit">' + APP.icon("pencil") + "</button></li>";
      }).join("") : '<li class="empty" style="padding:30px 10px"><p style="margin:0">Nothing recorded. Spent something? Add it now.</p></li>';
      $("dayList").dataset.items = JSON.stringify(res.expenses);
    } catch (e) { APP.toast(e.message, "error"); }
  }

  document.addEventListener("DOMContentLoaded", function () {
    $("calDow").innerHTML = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => '<div class="cal-dow">' + d + "</div>").join("");
    $("prevMonth").addEventListener("click", function () { month = APP.shiftMonth(month, -1); load(); });
    $("nextMonth").addEventListener("click", function () { if (month < APP.month) { month = APP.shiftMonth(month, 1); load(); } });
    $("todayBtn").addEventListener("click", function () { month = APP.month; selected = APP.today; load(); });
    $("calGrid").addEventListener("click", function (e) {
      const cell = e.target.closest(".cal-day[data-date]");
      if (cell && !cell.disabled) loadDay(cell.getAttribute("data-date"));
    });
    $("addForDay").addEventListener("click", function () { APP.openExpenseModal(null, { date: selected }); });
    $("dayList").addEventListener("click", function (e) {
      const btn = e.target.closest("[data-edit]");
      if (!btn) return;
      const items = JSON.parse(this.dataset.items || "[]");
      const exp = items.find((x) => String(x.id) === btn.getAttribute("data-edit"));
      if (exp) APP.openExpenseModal(exp);
    });
    load();
  });
  document.addEventListener("expenses:changed", load);
})();
