/* reports.js — monthly financial report with charts and insights */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let report = null;

  async function load() {
    const month = $("monthPicker").value || APP.month;
    $("nextMonth").disabled = month >= APP.month;
    history.replaceState(null, "", "/reports?month=" + month);
    $("csvReport").href = "/export/report?month=" + month;
    $("printReport").href = "/report/print?month=" + month;
    try {
      await APP.loadCategories();
      const data = await APP.api("/api/report?month=" + month);
      report = data.report;
      render();
    } catch (e) { APP.toast(e.message, "error"); }
  }

  function render() {
    const r = report;
    const b = r.budget;
    $("reportTitle").textContent = r.month_label;

    $("kTotal").textContent = APP.inr(r.total);
    const ch = r.previous_month.change_percent;
    $("kTotalSub").innerHTML = r.transactions + " transactions" + (ch == null ? "" :
      ' · <span class="delta ' + (ch > 0 ? "up" : "down") + '">' + (ch > 0 ? "+" : "") + Math.round(ch) + "%</span> vs " + APP.escape(r.previous_month.label.split(" ")[0]));
    $("kAvg").textContent = APP.inr(r.average_daily);
    $("kAvgSub").textContent = "Over " + r.days_elapsed + " day" + (r.days_elapsed === 1 ? "" : "s") + (r.projected_total ? " · on pace for " + APP.inr(r.projected_total) : "");
    if (r.highest_category) {
      $("kTop").textContent = r.highest_category.category;
      $("kTopSub").textContent = APP.inr(r.highest_category.total) + " · " + Math.round(r.highest_category.percent) + "% of total";
    } else {
      $("kTop").textContent = "—";
      $("kTopSub").textContent = "No spending";
    }
    if (b.budget) {
      $("kBudget").textContent = Math.round(b.percent) + "%";
      $("kBudget").style.color = b.status === "exceeded" ? "var(--chili)" : b.status === "warning" ? "#C98500" : "";
      $("kBudgetSub").textContent = (b.remaining >= 0 ? APP.inr(b.remaining) + " left of " : APP.inr(-b.remaining) + " over ") + APP.inr(b.budget);
    } else {
      $("kBudget").textContent = "—";
      $("kBudget").style.color = "";
      $("kBudgetSub").innerHTML = '<a class="card-link" href="/budget?month=' + r.month + '">Set a budget</a>';
    }

    // Category table
    $("catTable").innerHTML = r.categories.length ? r.categories.map(function (c) {
      return '<tr style="cursor:pointer" data-cat="' + APP.escape(c.category) + '"><td>' + APP.catChip(c.category) + "</td><td>" + c.count + "</td>" +
        '<td><div style="display:flex;align-items:center;gap:8px"><div class="mini-bar" style="flex:1"><span style="width:' + c.percent + "%;background:" + c.color + '"></span></div><span class="muted" style="font-size:12.5px;min-width:38px">' + Math.round(c.percent) + "%</span></div></td>" +
        '<td class="amt num">' + APP.inr(c.total) + "</td></tr>";
    }).join("") + '<tr><td><strong>Total</strong></td><td><strong>' + r.transactions + '</strong></td><td></td><td class="amt num">' + APP.inr(r.total) + "</td></tr>"
      : '<tr><td colspan="4" class="muted">No expenses recorded in ' + APP.escape(r.month_label) + ".</td></tr>";

    // Payment bars
    const maxPay = Math.max.apply(null, r.payments.map((p) => p.total).concat([1]));
    $("payBars").innerHTML = r.payments.map(function (p) {
      return '<div><div class="cat-bar-head"><span>' + APP.icon(APP.PAYMENT_ICONS[p.method] || "circle-ellipsis") + APP.escape(p.method) + '</span><span class="muted"><strong class="num" style="color:var(--text)">' + APP.inr(p.total) + "</strong> · " + p.count + (p.count === 1 ? " payment" : " payments") + '</span></div><div class="mini-bar"><span style="width:' + (p.total / maxPay * 100) + '%;background:var(--jade)"></span></div></div>';
    }).join("");

    $("insightList").innerHTML = r.insights.map(function (i) {
      return '<li class="insight ' + i.type + '">' + APP.icon(i.icon) + "<span>" + APP.escape(i.text) + "</span></li>";
    }).join("");
    $("tipList").innerHTML = r.tips.map(function (t) {
      return '<div class="tip"><div class="tip-icon">' + APP.icon(t.icon) + "</div><div><h4>" + APP.escape(t.title) + "</h4><p>" + APP.escape(t.text) + "</p></div></div>";
    }).join("");
    drawCharts();
  }

  function drawCharts() {
    const r = report;
    const jade = APP.cssVar("--jade");

    // Line chart: daily trend for the month
    const ctx = $("dailyChart").getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 280);
    grad.addColorStop(0, jade + "40");
    grad.addColorStop(1, jade + "00");
    const datasets = [{
      label: "Spent", data: r.daily.values, borderColor: jade, backgroundColor: grad, fill: true,
      tension: 0.3, pointRadius: 2, pointHoverRadius: 5, pointBackgroundColor: jade, borderWidth: 2.5,
    }];
    if (r.budget.budget) {
      const target = Math.round(r.budget.budget / r.days_in_month);
      datasets.push({ label: "Daily budget", data: r.daily.values.map(() => target), borderColor: APP.cssVar("--marigold"), borderDash: [6, 5], borderWidth: 1.5, pointRadius: 0, fill: false });
      $("dailySub").textContent = "Dashed line = daily budget of " + APP.inr(target);
    } else {
      $("dailySub").textContent = "Each day of the month";
    }
    APP.makeChart("daily", $("dailyChart"), {
      type: "line",
      data: { labels: r.daily.labels, datasets: datasets },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: 10, maxRotation: 0 } },
          y: { beginAtZero: true, border: { display: false }, ticks: { callback: (v) => APP.inrShort(v), maxTicksLimit: 6 } },
        },
        plugins: { tooltip: { displayColors: datasets.length > 1, callbacks: {
          title: (items) => items[0].label + " " + APP.monthLabel(r.month, true),
          label: (c) => " " + c.dataset.label + ": " + APP.inr(c.parsed.y) } } },
      },
    });

    // Pie chart: categories
    if (r.categories.length) {
      APP.makeChart("pie", $("pieChart"), {
        type: "pie",
        data: {
          labels: r.categories.map((c) => c.category),
          datasets: [{ data: r.categories.map((c) => c.total), backgroundColor: r.categories.map((c) => c.color), borderColor: APP.cssVar("--surface"), borderWidth: 2 }],
        },
        options: {
          plugins: {
            legend: { display: true, position: "bottom", labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 3, padding: 12 } },
            tooltip: { callbacks: { label: (c) => " " + c.label + ": " + APP.inr(c.parsed) + " (" + r.categories[c.dataIndex].percent + "%)" } },
          },
        },
      });
    } else if (APP.charts.pie) {
      APP.charts.pie.destroy();
      delete APP.charts.pie;
    }

    // Bar chart: month comparison
    const chili = APP.cssVar("--chili");
    APP.makeChart("compare", $("compareChart"), {
      type: "bar",
      data: {
        labels: r.comparison.map((m) => m.label),
        datasets: [
          { label: "Spent", data: r.comparison.map((m) => m.total), borderRadius: 7, maxBarThickness: 40,
            backgroundColor: r.comparison.map((m) => (m.budget && m.total > m.budget ? chili : m.month === r.month ? jade : jade + "80")) },
          { type: "line", label: "Budget", data: r.comparison.map((m) => m.budget || null), borderColor: APP.cssVar("--marigold"),
            backgroundColor: APP.cssVar("--marigold"), borderWidth: 2, pointRadius: 3, stepped: "middle", spanGaps: true },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true, border: { display: false }, ticks: { callback: (v) => APP.inrShort(v), maxTicksLimit: 5 } } },
        plugins: {
          legend: { display: true, position: "bottom", align: "end", labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 3 } },
          tooltip: { displayColors: true, callbacks: { label: (c) => " " + c.dataset.label + ": " + (c.parsed.y == null ? "not set" : APP.inr(c.parsed.y)) } },
        },
      },
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    const params = new URLSearchParams(location.search);
    if (params.get("month")) $("monthPicker").value = params.get("month");
    $("monthPicker").addEventListener("change", load);
    $("prevMonth").addEventListener("click", function () { $("monthPicker").value = APP.shiftMonth($("monthPicker").value || APP.month, -1); load(); });
    $("nextMonth").addEventListener("click", function () {
      const next = APP.shiftMonth($("monthPicker").value || APP.month, 1);
      if (next <= APP.month) { $("monthPicker").value = next; load(); }
    });
    $("catTable").addEventListener("click", function (e) {
      const row = e.target.closest("tr[data-cat]");
      if (row) window.location.href = "/expenses?category=" + encodeURIComponent(row.getAttribute("data-cat")) + "&month=" + report.month;
    });
    load();
  });
  document.addEventListener("expenses:changed", load);
  document.addEventListener("themechange", function () { if (report) drawCharts(); });
})();
