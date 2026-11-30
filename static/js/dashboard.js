/* dashboard.js — loads /api/dashboard and draws the dashboard */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let summary = null;
  let trend = null;
  let period = "daily";

  const STATUS_TEXT = {
    safe: ["circle-check", "On track"],
    warning: ["triangle-alert", "80% of budget used"],
    exceeded: ["siren", "Budget exceeded"],
    none: ["target", "No budget set"],
  };

  async function load() {
    try {
      await APP.loadCategories();
      summary = await APP.api("/api/dashboard");
    } catch (e) {
      APP.toast(e.message, "error");
      return;
    }
    const empty = summary.all_time_transactions === 0;
    $("welcome").classList.toggle("hidden", !empty);
    $("dash").classList.toggle("hidden", empty);
    if (empty) return;
    renderHero();
    renderStats();
    renderDonut();
    renderRecent();
    renderInsights();
    renderMonthly();
    loadTrend();
  }

  // ---------------- Hero ----------------
  function renderHero() {
    const b = summary.budget;
    const [ic, label] = STATUS_TEXT[b.status];
    const status = $("heroStatus");
    status.className = "hero-status " + b.status;
    status.innerHTML = APP.icon(ic) + label;

    if (b.status === "none") {
      $("heroLabel").textContent = "Monthly budget";
      $("heroFigure").innerHTML = "Not set";
      $("heroNote").innerHTML = 'Set your monthly allowance to see how much you can safely spend each day. <a href="/budget" class="card-link" style="color:#FFC95A">Set budget</a>';
    } else if (b.remaining <= 0) {
      $("heroLabel").textContent = "Over budget by";
      $("heroFigure").innerHTML = APP.inr(-b.remaining);
      $("heroNote").innerHTML = "You have spent <strong>" + APP.inr(b.spent) + "</strong> against a budget of <strong>" + APP.inr(b.budget) +
        "</strong>. Pause non-essential spending until next month.";
    } else {
      $("heroLabel").textContent = "Safe to spend per day";
      $("heroFigure").innerHTML = APP.inr(Math.floor(b.daily_allowance || b.remaining)) + "<small>/ day</small>";
      $("heroNote").innerHTML = "<strong>" + APP.inr(b.remaining) + "</strong> left of your " + APP.inr(b.budget) + " budget" +
        (b.days_left ? " for the next <strong>" + b.days_left + " day" + (b.days_left === 1 ? "" : "s") + "</strong>" : "") + ".";
    }

    // Allowance strip: each category is a segment of the budget
    $("stripSpent").textContent = APP.inr(b.spent);
    $("stripBudget").textContent = b.budget ? "of " + APP.inr(b.budget) : "";
    const scale = Math.max(b.budget, b.spent) || 1;
    const strip = $("strip");
    let html = "";
    summary.categories.forEach(function (c) {
      html += '<div class="seg" title="' + APP.escape(c.category) + ": " + APP.inr(c.total) + '" style="width:0;background:' + c.color + '" data-w="' + (c.total / scale * 100) + '"></div>';
    });
    if (b.budget) {
      html += '<div class="tick" style="left:' + (b.budget * 0.8 / scale * 100) + '%"><span>80%</span></div>';
      if (b.spent > b.budget) html += '<div class="tick" style="left:' + (b.budget / scale * 100) + '%;background:#FF9C91"><span style="color:#FF9C91">Budget</span></div>';
    }
    strip.innerHTML = html;
    strip.classList.toggle("over", b.status === "exceeded");
    requestAnimationFrame(function () {
      strip.querySelectorAll(".seg").forEach(function (s) { s.style.width = s.getAttribute("data-w") + "%"; });
    });
    $("stripLeft").textContent = b.budget ? (b.remaining >= 0 ? APP.inr(b.remaining) + " left" : APP.inr(-b.remaining) + " over") : "Set a budget to track progress";
    $("stripPct").textContent = b.budget ? Math.round(b.percent) + "% used" : "";
    $("stripLegend").innerHTML = summary.categories.slice(0, 6).map(function (c) {
      return '<span><i style="background:' + c.color + '"></i>' + APP.escape(c.category) + " " + APP.inr(c.total) + "</span>";
    }).join("");
  }

  // ---------------- Stat tiles ----------------
  function deltaHTML(now, before, label) {
    if (!before) return '<span class="muted">' + label + "</span>";
    const change = Math.round((now - before) / before * 100);
    const up = change > 0;
    return '<span class="delta ' + (up ? "up" : "down") + '">' + APP.icon(up ? "arrow-up-right" : "arrow-down-right") + Math.abs(change) + "%</span> vs " + label;
  }
  function renderStats() {
    $("statMonth").textContent = APP.inr(summary.month_total);
    $("statMonthFoot").innerHTML = summary.last_month_total
      ? APP.inr(summary.last_month_total) + " last month"
      : "Average " + APP.inr(summary.average_daily) + " a day";
    $("statToday").textContent = APP.inr(summary.today_total);
    $("statTodayFoot").innerHTML = summary.today_count
      ? summary.today_count + " expense" + (summary.today_count === 1 ? "" : "s") + " · " + deltaHTML(summary.today_total, summary.yesterday_total, "yesterday")
      : "Nothing logged yet today";
    $("statCount").textContent = summary.transactions;
    $("statCountFoot").textContent = "This month · " + summary.all_time_transactions + " all time";
    const top = summary.highest_category;
    if (top) {
      $("statTop").textContent = top.category;
      $("statTopFoot").textContent = APP.inr(top.total) + " · " + Math.round(top.percent) + "% of spending";
      const iconBox = $("statTopIcon");
      iconBox.style.background = top.color + "1f";
      iconBox.style.color = top.color;
      iconBox.innerHTML = APP.icon(top.icon);
    } else {
      $("statTop").textContent = "—";
      $("statTopFoot").textContent = "No spending this month";
    }
  }

  // ---------------- Charts ----------------
  async function loadTrend() {
    try {
      trend = await APP.api("/api/trend?period=" + period);
      renderTrend();
    } catch (e) { APP.toast(e.message, "error"); }
  }

  function renderTrend() {
    if (!trend) return;
    const jade = APP.cssVar("--jade");
    const canvas = $("trendChart");
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, jade + "40");
    gradient.addColorStop(1, jade + "00");
    $("trendSub").textContent = { daily: "Last 30 days", weekly: "Last 12 weeks", monthly: "Last 12 months" }[period];

    const datasets = [{
      label: "Spent",
      data: trend.values,
      borderColor: jade,
      backgroundColor: period === "daily" ? gradient : jade,
      fill: period === "daily",
      tension: 0.35,
      pointRadius: 0,
      pointHoverRadius: 5,
      pointBackgroundColor: jade,
      borderWidth: period === "daily" ? 2.5 : 0,
      borderRadius: 6,
      maxBarThickness: 34,
    }];
    // Daily budget target as a dashed line
    const b = summary.budget;
    if (period === "daily" && b.budget) {
      const days = new Date(Number(APP.month.slice(0, 4)), Number(APP.month.slice(5, 7)), 0).getDate();
      const target = Math.round(b.budget / days);
      datasets.push({
        type: "line", label: "Daily budget", data: trend.values.map(function () { return target; }),
        borderColor: APP.cssVar("--marigold"), borderDash: [6, 5], borderWidth: 1.5, pointRadius: 0, fill: false,
      });
    }
    APP.makeChart("trend", canvas, {
      type: period === "daily" ? "line" : "bar",
      data: { labels: trend.labels, datasets: datasets },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { maxTicksLimit: period === "daily" ? 8 : 12, maxRotation: 0 } },
          y: { beginAtZero: true, border: { display: false }, ticks: { callback: (v) => APP.inrShort(v), maxTicksLimit: 6 } },
        },
        plugins: {
          tooltip: { displayColors: datasets.length > 1, callbacks: { label: (c) => " " + c.dataset.label + ": " + APP.inr(c.parsed.y) } },
        },
      },
    });
  }

  function renderDonut() {
    const cats = summary.categories;
    $("donutTotal").textContent = APP.inr(summary.month_total);
    if (!cats.length) {
      $("catLegend").innerHTML = '<li style="display:block" class="muted">No spending this month yet.</li>';
      if (APP.charts.cat) APP.charts.cat.destroy();
      return;
    }
    APP.makeChart("cat", $("catChart"), {
      type: "doughnut",
      data: {
        labels: cats.map((c) => c.category),
        datasets: [{
          data: cats.map((c) => c.total),
          backgroundColor: cats.map((c) => c.color),
          borderColor: APP.cssVar("--surface"),
          borderWidth: 3,
          hoverOffset: 6,
        }],
      },
      options: {
        cutout: "72%",
        plugins: { tooltip: { callbacks: { label: (c) => " " + c.label + ": " + APP.inr(c.parsed) + " (" + cats[c.dataIndex].percent + "%)" } } },
      },
    });
    $("catLegend").innerHTML = cats.slice(0, 6).map(function (c) {
      return '<li><i style="background:' + c.color + '"></i><span>' + APP.escape(c.category) + '</span><span class="num">' + APP.inr(c.total) + '</span><span class="pct">' + Math.round(c.percent) + "%</span></li>";
    }).join("");
  }

  function renderMonthly() {
    const data = summary.monthly_overview;
    const jade = APP.cssVar("--jade");
    const chili = APP.cssVar("--chili");
    APP.makeChart("month", $("monthChart"), {
      type: "bar",
      data: {
        labels: data.map((m) => m.label),
        datasets: [
          {
            label: "Spent", data: data.map((m) => m.total), borderRadius: 7, maxBarThickness: 38,
            backgroundColor: data.map((m) => (m.budget && m.total > m.budget ? chili : jade)),
          },
          {
            type: "line", label: "Budget", data: data.map((m) => m.budget || null), borderColor: APP.cssVar("--marigold"),
            backgroundColor: APP.cssVar("--marigold"), borderWidth: 2, pointRadius: 3, stepped: "middle", spanGaps: true,
          },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, border: { display: false }, ticks: { callback: (v) => APP.inrShort(v), maxTicksLimit: 5 } },
        },
        plugins: {
          legend: { display: true, position: "bottom", align: "end", labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 3 } },
          tooltip: { displayColors: true, callbacks: { label: (c) => " " + c.dataset.label + ": " + (c.parsed.y == null ? "not set" : APP.inr(c.parsed.y)) } },
        },
      },
    });
  }

  // ---------------- Lists ----------------
  function renderRecent() {
    const list = $("recentList");
    if (!summary.recent.length) {
      list.innerHTML = '<li class="empty">No expenses yet.</li>';
      return;
    }
    list.innerHTML = summary.recent.map(function (e) {
      return '<li class="tx">' + APP.catBadge(e.category) +
        '<div class="tx-main"><div class="tx-title">' + APP.escape(e.description) + '</div><div class="tx-meta">' +
        APP.escape(e.category) + " · " + APP.relDate(e.date) + " · " + APP.escape(e.payment_method) + "</div></div>" +
        '<div class="tx-amt num">−' + APP.inr(e.amount) + "</div></li>";
    }).join("");
  }

  function renderInsights() {
    $("insightList").innerHTML = summary.insights.map(function (i) {
      return '<li class="insight ' + i.type + '">' + APP.icon(i.icon) + "<span>" + APP.escape(i.text) + "</span></li>";
    }).join("");
    $("tipList").innerHTML = summary.tips.map(function (t) {
      return '<div class="tip"><div class="tip-icon">' + APP.icon(t.icon) + "</div><div><h4>" + APP.escape(t.title) + "</h4><p>" + APP.escape(t.text) + "</p></div></div>";
    }).join("");
  }

  // ---------------- Events ----------------
  document.addEventListener("DOMContentLoaded", function () {
    $("trendTabs").addEventListener("click", function (e) {
      const btn = e.target.closest("button[data-period]");
      if (!btn) return;
      period = btn.getAttribute("data-period");
      this.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
      loadTrend();
    });
    $("loadDemo").addEventListener("click", async function () {
      this.disabled = true;
      try {
        const res = await APP.api("/api/demo-data", { method: "POST", body: {} });
        APP.toast(res.message);
        await APP.refreshStatus();
        load();
      } catch (e) { APP.toast(e.message, "error"); }
      this.disabled = false;
    });
    load();
  });
  document.addEventListener("expenses:changed", load);
  document.addEventListener("themechange", function () {
    if (!summary || summary.all_time_transactions === 0) return;
    renderTrend(); renderDonut(); renderMonthly();
  });
})();
