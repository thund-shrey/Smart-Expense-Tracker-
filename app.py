"""
app.py
------
Flask web server for the Smart Expense Tracker.

Run it with:   python3 app.py
Then open:     http://127.0.0.1:5000

Pages are HTML templates (templates/ folder). The pages load their data
from the small JSON API below using JavaScript (static/js/ folder).
"""

import csv
import io
from datetime import datetime

from flask import Flask, Response, jsonify, render_template, request

import database as db
import tracker

app = Flask(__name__)
app.config["JSON_SORT_KEYS"] = False
app.json.ensure_ascii = False  # keep the ₹ symbol readable in JSON


# Create the database (and default categories) as soon as the app starts
tracker.load_data()


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def json_error(message, status=400, errors=None):
    return jsonify({"ok": False, "message": message, "errors": errors or {}}), status


def read_json():
    """Read the JSON body of a request safely (returns {} if missing/broken)."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def filters_from_request():
    """Collect filter values from the URL query string."""
    args = request.args
    return {
        "search": args.get("search", "").strip(),
        "category": args.get("category", "").strip(),
        "payment": args.get("payment", "").strip(),
        "month": args.get("month", "").strip(),
        "start": args.get("start", "").strip(),
        "end": args.get("end", "").strip(),
        "date": args.get("date", "").strip(),
        "sort": args.get("sort", "date_desc").strip(),
    }


@app.context_processor
def inject_globals():
    """Values available in every HTML template."""
    return {
        "app_name": "Smart Expense Tracker",
        "today": tracker.today().isoformat(),
        "current_month": tracker.current_month(),
        "payment_methods": tracker.PAYMENT_METHODS,
        "year": tracker.today().year,
    }


# ---------------------------------------------------------------------------
# Pages
# ---------------------------------------------------------------------------
@app.route("/")
def dashboard_page():
    return render_template("dashboard.html", page="dashboard", title="Dashboard")


@app.route("/add")
def add_page():
    return render_template("add_expense.html", page="add", title="Add Expense")


@app.route("/expenses")
def expenses_page():
    return render_template("expenses.html", page="expenses", title="Expenses")


@app.route("/budget")
def budget_page():
    return render_template("budget.html", page="budget", title="Budget")


@app.route("/reports")
def reports_page():
    return render_template("reports.html", page="reports", title="Reports & Insights")


@app.route("/calendar")
def calendar_page():
    return render_template("calendar.html", page="calendar", title="Calendar")


@app.route("/settings")
def settings_page():
    return render_template("settings.html", page="settings", title="Settings")


@app.route("/report/print")
def print_report_page():
    """A clean printable monthly report (use the browser's Save as PDF)."""
    month = tracker.safe_month(request.args.get("month"))
    report = tracker.generate_report(month)
    expenses = db.fetch_expenses({"month": month, "sort": "date_asc"})
    return render_template("print_report.html", report=report, expenses=expenses,
                           inr=tracker.format_inr,
                           generated=datetime.now().strftime("%d %b %Y, %I:%M %p"))


# ---------------------------------------------------------------------------
# API: expenses
# ---------------------------------------------------------------------------
@app.route("/api/expenses", methods=["GET"])
def api_list_expenses():
    expenses = tracker.view_expenses(filters_from_request())
    return jsonify({"ok": True, "expenses": expenses,
                    "count": len(expenses), "total": tracker.total_of(expenses)})


@app.route("/api/expenses", methods=["POST"])
def api_add_expense():
    expense, errors = tracker.add_expense(read_json())
    if errors:
        return json_error("Please fix the highlighted fields.", 400, errors)
    return jsonify({"ok": True, "message": "Expense added.", "expense": expense,
                    "budget": tracker.check_budget(expense["date"][:7])}), 201


@app.route("/api/expenses/<int:expense_id>", methods=["GET"])
def api_get_expense(expense_id):
    expense = db.fetch_expense(expense_id)
    if expense is None:
        return json_error("Expense not found.", 404)
    return jsonify({"ok": True, "expense": expense})


@app.route("/api/expenses/<int:expense_id>", methods=["PUT"])
def api_edit_expense(expense_id):
    expense, errors = tracker.edit_expense(expense_id, read_json())
    if "not_found" in errors:
        return json_error("Expense not found.", 404)
    if errors:
        return json_error("Please fix the highlighted fields.", 400, errors)
    return jsonify({"ok": True, "message": "Expense updated.", "expense": expense,
                    "budget": tracker.check_budget(expense["date"][:7])})


@app.route("/api/expenses/<int:expense_id>", methods=["DELETE"])
def api_delete_expense(expense_id):
    if not tracker.delete_expense(expense_id):
        return json_error("Expense not found.", 404)
    return jsonify({"ok": True, "message": "Expense deleted."})


# ---------------------------------------------------------------------------
# API: categories and smart suggestion
# ---------------------------------------------------------------------------
@app.route("/api/categories", methods=["GET"])
def api_categories():
    return jsonify({"ok": True, "categories": db.fetch_categories()})


@app.route("/api/categories", methods=["POST"])
def api_add_category():
    data = read_json()
    category, error = tracker.add_category(data.get("name"), data.get("color"), data.get("icon") or "tag")
    if error:
        return json_error(error, 400, {"name": error})
    return jsonify({"ok": True, "message": "Category added.", "category": category}), 201


@app.route("/api/categories/<int:category_id>", methods=["DELETE"])
def api_delete_category(category_id):
    deleted, message = db.delete_category_row(category_id)
    if not deleted:
        return json_error(message, 400)
    return jsonify({"ok": True, "message": message})


@app.route("/api/suggest")
def api_suggest():
    return jsonify({"ok": True, **tracker.suggest_category(request.args.get("description", ""))})


# ---------------------------------------------------------------------------
# API: budget, dashboard, reports, calendar, notifications
# ---------------------------------------------------------------------------
@app.route("/api/budget", methods=["GET"])
def api_get_budget():
    month = tracker.safe_month(request.args.get("month"))
    expenses = db.fetch_expenses({"month": month})
    status = tracker.check_budget(month)
    return jsonify({"ok": True, "budget": status,
                    "categories": tracker.category_breakdown(expenses, status["budget"]),
                    "history": tracker.monthly_comparison(month, 6),
                    "saved_budgets": db.fetch_all_budgets()})


@app.route("/api/budget", methods=["POST"])
def api_set_budget():
    data = read_json()
    status, errors = tracker.set_budget(data.get("month") or tracker.current_month(), data.get("amount"))
    if errors:
        return json_error("Please fix the highlighted fields.", 400, errors)
    return jsonify({"ok": True, "message": "Budget saved.", "budget": status})


@app.route("/api/dashboard")
def api_dashboard():
    return jsonify({"ok": True, **tracker.dashboard_summary()})


@app.route("/api/trend")
def api_trend():
    period = request.args.get("period", "daily")
    if period not in ("daily", "weekly", "monthly"):
        period = "daily"
    return jsonify({"ok": True, **tracker.spending_trend(period)})


@app.route("/api/report")
def api_report():
    report = tracker.generate_report(request.args.get("month"))
    report["available_months"] = db.months_with_expenses()
    return jsonify({"ok": True, "report": report})


@app.route("/api/calendar")
def api_calendar():
    return jsonify({"ok": True, **tracker.calendar_data(request.args.get("month"))})


@app.route("/api/notifications")
def api_notifications():
    budget = tracker.check_budget(tracker.current_month())
    return jsonify({"ok": True, "notifications": tracker.get_notifications(), "budget": budget})


# ---------------------------------------------------------------------------
# API: data tools (demo data / reset)
# ---------------------------------------------------------------------------
@app.route("/api/demo-data", methods=["POST"])
def api_demo_data():
    if db.count_expenses() > 0:
        return json_error("Demo data can only be loaded into an empty tracker. Clear your data first.", 400)
    count = tracker.generate_demo_data(4)
    return jsonify({"ok": True, "message": "Loaded %d sample expenses." % count})


@app.route("/api/reset", methods=["POST"])
def api_reset():
    if read_json().get("confirm") != "DELETE":
        return json_error("Type DELETE to confirm.", 400)
    db.clear_all_data()
    return jsonify({"ok": True, "message": "All data has been cleared."})


# ---------------------------------------------------------------------------
# Downloads
# ---------------------------------------------------------------------------
def csv_response(rows, header, filename):
    buffer = io.StringIO()
    buffer.write("﻿")  # BOM so Excel shows ₹ correctly
    writer = csv.writer(buffer)
    writer.writerow(header)
    for row in rows:
        writer.writerow(row)
    return Response(buffer.getvalue(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": "attachment; filename=%s" % filename})


@app.route("/export/csv")
def export_csv():
    """Download expenses (respecting any filters) as a CSV file."""
    expenses = tracker.view_expenses(filters_from_request())
    rows = []
    for e in expenses:
        rows.append([e["id"], e["date"], e["category"], e["description"],
                     e["payment_method"], "%.2f" % e["amount"]])
    rows.append([])
    rows.append(["", "", "", "", "TOTAL (INR)", "%.2f" % tracker.total_of(expenses)])
    filename = "expenses_%s.csv" % tracker.today().isoformat()
    return csv_response(rows, ["ID", "Date", "Category", "Description", "Payment Method", "Amount (INR)"], filename)


@app.route("/export/report")
def export_report():
    """Download a monthly report as a CSV file."""
    month = tracker.safe_month(request.args.get("month"))
    report = tracker.generate_report(month)
    b = report["budget"]
    rows = [
        ["Smart Expense Tracker - Monthly Report"],
        ["Month", report["month_label"]],
        ["Generated on", datetime.now().strftime("%d %b %Y %I:%M %p")],
        [],
        ["SUMMARY"],
        ["Total spending (INR)", "%.2f" % report["total"]],
        ["Transactions", report["transactions"]],
        ["Average daily spending (INR)", "%.2f" % report["average_daily"]],
        ["Highest spending category",
         report["highest_category"]["category"] if report["highest_category"] else "-"],
        ["Monthly budget (INR)", "%.2f" % b["budget"] if b["budget"] else "Not set"],
        ["Budget used (%)", "%.1f" % b["percent"] if b["budget"] else "-"],
        ["Remaining budget (INR)", "%.2f" % b["remaining"] if b["budget"] else "-"],
        [],
        ["CATEGORY-WISE SPENDING"],
        ["Category", "Transactions", "Amount (INR)", "Share of total (%)"],
    ]
    for c in report["categories"]:
        rows.append([c["category"], c["count"], "%.2f" % c["total"], "%.1f" % c["percent"]])
    rows += [[], ["MONTH COMPARISON"], ["Month", "Spent (INR)", "Budget (INR)"]]
    for m in report["comparison"]:
        rows.append([m["label"], "%.2f" % m["total"], "%.2f" % m["budget"] if m["budget"] else "-"])
    rows += [[], ["INSIGHTS"]]
    for item in report["insights"]:
        rows.append([item["text"]])
    rows += [[], ["ALL EXPENSES"], ["Date", "Category", "Description", "Payment Method", "Amount (INR)"]]
    for e in db.fetch_expenses({"month": month, "sort": "date_asc"}):
        rows.append([e["date"], e["category"], e["description"], e["payment_method"], "%.2f" % e["amount"]])

    return csv_response(rows[1:], rows[0], "report_%s.csv" % month)


# ---------------------------------------------------------------------------
# Error pages
# ---------------------------------------------------------------------------
@app.errorhandler(404)
def not_found(error):
    if request.path.startswith("/api/"):
        return json_error("Not found.", 404)
    return render_template("404.html", page="", title="Page not found"), 404


@app.errorhandler(405)
def method_not_allowed(error):
    return json_error("Method not allowed.", 405)


@app.errorhandler(500)
def server_error(error):
    if request.path.startswith("/api/"):
        return json_error("Something went wrong on the server.", 500)
    return render_template("404.html", page="", title="Something went wrong",
                           message="Something went wrong. Please try again."), 500


if __name__ == "__main__":
    import os
    # We use port 5050 because macOS uses port 5000 for AirPlay Receiver.
    port = int(os.environ.get("PORT", 5050))
    if os.environ.get("WERKZEUG_RUN_MAIN") != "true":
        print("\n  Smart Expense Tracker is running!")
        print("  Open  http://127.0.0.1:%d  in your browser.  (Press CTRL+C to stop)\n" % port)
    app.run(debug=True, host="127.0.0.1", port=port)
