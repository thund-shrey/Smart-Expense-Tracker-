"""
tracker.py
----------
The "brain" of the Smart Expense Tracker.

This file follows the function plan from our project report:
  load_data(), add_expense(), view_expenses(), search_expenses(),
  edit_expense(), delete_expense(), set_budget(), check_budget(),
  suggest_category(), generate_report(), show_chart() data, etc.

It uses plain Python (lists, dictionaries, loops, conditions and
try/except) so it is easy to read. The web app (app.py) and the
terminal version (cli.py) both use these same functions.
"""

import calendar
import random
from datetime import date, datetime, timedelta

import database as db

PAYMENT_METHODS = ["Cash", "UPI", "Card", "Other"]

WARNING_PERCENT = 80        # show a warning at 80% of the budget
MAX_AMOUNT = 1000000        # ₹10,00,000 upper limit for one expense
MAX_DESCRIPTION = 120       # characters
MAX_BUDGET = 10000000       # ₹1,00,00,000
OLDEST_ALLOWED_YEAR = 2000

CUSTOM_COLORS = ["#6366F1", "#06B6D4", "#84CC16", "#F43F5E", "#A855F7",
                 "#22C55E", "#FB923C", "#3B82F6", "#D946EF", "#0D9488"]

# Keywords used for automatic category suggestion.
CATEGORY_KEYWORDS = {
    "Food": [
        "pizza", "burger", "restaurant", "coffee", "tea", "chai", "lunch", "dinner",
        "breakfast", "snack", "snacks", "canteen", "mess", "cafe", "zomato", "swiggy",
        "maggi", "juice", "food", "biryani", "momos", "dominos", "mcdonalds", "kfc",
        "starbucks", "grocery", "groceries", "milk", "fruits", "bakery", "sandwich",
        "pasta", "icecream", "ice cream", "chocolate", "dosa", "thali", "paratha",
        "samosa", "water bottle", "blinkit", "zepto", "drinks", "meal", "noodles",
    ],
    "Travel": [
        "bus", "metro", "auto", "petrol", "diesel", "cab", "taxi", "uber", "ola",
        "rapido", "train", "flight", "ticket", "fuel", "rickshaw", "toll", "parking",
        "irctc", "travel", "bike", "scooty", "trip", "commute", "redbus", "railway",
    ],
    "Education": [
        "book", "books", "stationery", "course", "pen", "pens", "notebook", "notebooks",
        "fees", "fee", "tuition", "exam", "printout", "print", "xerox", "photocopy",
        "udemy", "coursera", "library", "lab", "calculator", "assignment", "college",
        "project", "workshop", "seminar", "certification", "register", "file",
    ],
    "Entertainment": [
        "netflix", "movie", "movies", "gaming", "game", "games", "spotify", "prime",
        "hotstar", "youtube", "concert", "party", "pvr", "inox", "bowling", "club",
        "steam", "playstation", "xbox", "show", "outing", "fest", "event", "jiocinema",
        "subscription", "music", "bookmyshow",
    ],
    "Bills": [
        "recharge", "electricity", "wifi", "internet", "rent", "bill", "bills",
        "mobile", "phone", "broadband", "water bill", "gas", "postpaid", "prepaid",
        "jio", "airtel", "vi", "laundry", "maintenance", "emi", "hostel", "pg",
    ],
    "Shopping": [
        "clothes", "shirt", "tshirt", "t-shirt", "jeans", "shoes", "amazon", "flipkart",
        "myntra", "ajio", "meesho", "mall", "shopping", "bag", "watch", "earphones",
        "headphones", "charger", "gift", "cosmetics", "perfume", "jacket", "dress",
        "accessories", "nykaa", "decathlon",
    ],
    "Health": [
        "medicine", "medicines", "doctor", "pharmacy", "hospital", "gym", "clinic",
        "tablet", "tablets", "checkup", "dentist", "chemist", "protein", "vitamins",
        "medical", "fitness", "yoga", "apollo", "1mg", "pharmeasy", "spectacles",
    ],
}


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
def today():
    return date.today()


def current_month():
    return today().strftime("%Y-%m")


def format_inr(amount, always_decimals=False):
    """
    Format a number the Indian way:
        123456.5 -> '₹1,23,456.50'      1000 -> '₹1,000'
    (used by the terminal app, insights and the printable report)
    """
    try:
        amount = float(amount)
    except (TypeError, ValueError):
        amount = 0.0
    sign = "-" if amount < 0 else ""
    amount = abs(amount)
    whole, decimals = ("%.2f" % amount).split(".")
    if len(whole) > 3:
        last_three = whole[-3:]
        rest = whole[:-3]
        groups = []
        while len(rest) > 2:
            groups.insert(0, rest[-2:])
            rest = rest[:-2]
        if rest:
            groups.insert(0, rest)
        whole = ",".join(groups) + "," + last_three
    if decimals == "00" and not always_decimals:
        return "%s₹%s" % (sign, whole)
    return "%s₹%s.%s" % (sign, whole, decimals)


def parse_date(text):
    """Turn 'YYYY-MM-DD' into a date object. Raises ValueError if invalid."""
    return datetime.strptime(str(text).strip(), "%Y-%m-%d").date()


def parse_month(text):
    """Check a 'YYYY-MM' string. Returns (year, month) or raises ValueError."""
    value = datetime.strptime(str(text).strip(), "%Y-%m")
    return value.year, value.month


def safe_month(text):
    """Return a valid 'YYYY-MM' string, falling back to the current month."""
    try:
        year, month = parse_month(text)
        return "%04d-%02d" % (year, month)
    except (TypeError, ValueError):
        return current_month()


def month_bounds(month):
    """First day, last day and number of days for a 'YYYY-MM' month."""
    year, mon = parse_month(month)
    days = calendar.monthrange(year, mon)[1]
    return date(year, mon, 1), date(year, mon, days), days


def shift_month(month, offset):
    """shift_month('2026-01', -1) -> '2025-12'"""
    year, mon = parse_month(month)
    index = year * 12 + (mon - 1) + offset
    return "%04d-%02d" % (index // 12, index % 12 + 1)


def month_label(month, short=False):
    year, mon = parse_month(month)
    name = calendar.month_abbr[mon] if short else calendar.month_name[mon]
    return "%s %d" % (name, year)


def days_elapsed_in_month(month):
    """How many days of this month have passed (whole month if it is in the past)."""
    first, last, days = month_bounds(month)
    now = today()
    if now < first:
        return 0
    if now > last:
        return days
    return now.day


# ---------------------------------------------------------------------------
# Smart category suggestion
# ---------------------------------------------------------------------------
def suggest_category(description):
    """
    Suggest a category from words in the description.
    Returns a dict: {"category": name or None, "keyword": matched word}
    """
    if not description:
        return {"category": None, "keyword": None}

    text = description.lower()
    # Replace punctuation with spaces so "pizza," still matches "pizza"
    clean = ""
    for ch in text:
        clean += ch if (ch.isalnum() or ch in " -") else " "
    words = clean.split()

    scores = {}
    first_match = {}
    for category, keywords in CATEGORY_KEYWORDS.items():
        for keyword in keywords:
            if " " in keyword:
                found = keyword in clean
            else:
                found = keyword in words or (len(keyword) >= 5 and keyword in clean)
            if found:
                scores[category] = scores.get(category, 0) + 1
                if category not in first_match:
                    first_match[category] = keyword

    # Custom categories: if the description contains a custom category's name
    for cat in db.fetch_categories():
        if not cat["is_default"] and cat["name"].lower() in clean:
            scores[cat["name"]] = scores.get(cat["name"], 0) + 2
            first_match.setdefault(cat["name"], cat["name"].lower())

    if not scores:
        return {"category": None, "keyword": None}

    best = max(scores, key=lambda name: scores[name])
    return {"category": best, "keyword": first_match[best]}


# ---------------------------------------------------------------------------
# Validation
# ---------------------------------------------------------------------------
def validate_expense(data):
    """
    Check user input for an expense.
    Returns (clean_dict, errors_dict). errors_dict is empty when valid.
    """
    errors = {}
    clean = {}

    # Amount: must be a number, greater than zero
    try:
        amount = round(float(str(data.get("amount", "")).replace(",", "").strip()), 2)
        if amount != amount or amount in (float("inf"), float("-inf")):
            raise ValueError
        if amount <= 0:
            errors["amount"] = "Amount must be greater than ₹0."
        elif amount > MAX_AMOUNT:
            errors["amount"] = "Amount cannot be more than %s." % format_inr(MAX_AMOUNT)
        else:
            clean["amount"] = amount
    except (TypeError, ValueError):
        errors["amount"] = "Please enter a valid amount."

    # Date: real calendar date, not in the future
    try:
        expense_date = parse_date(data.get("date", ""))
        if expense_date > today():
            errors["date"] = "Date cannot be in the future."
        elif expense_date.year < OLDEST_ALLOWED_YEAR:
            errors["date"] = "Date is too old."
        else:
            clean["date"] = expense_date.isoformat()
    except (TypeError, ValueError):
        errors["date"] = "Please enter a valid date (YYYY-MM-DD)."

    # Description: not empty, limited length
    description = str(data.get("description") or "").strip()
    if not description:
        errors["description"] = "Description cannot be empty."
    elif len(description) > MAX_DESCRIPTION:
        errors["description"] = "Description must be under %d characters." % MAX_DESCRIPTION
    else:
        clean["description"] = description

    # Category: must exist in the categories table
    category_name = str(data.get("category") or "").strip()
    if not category_name:
        errors["category"] = "Please choose a category."
    else:
        category = db.fetch_category_by_name(category_name)
        if category is None:
            errors["category"] = "Unknown category '%s'." % category_name
        else:
            clean["category"] = category["name"]

    # Payment method: one of the allowed options
    payment = str(data.get("payment_method") or "Cash").strip()
    match = None
    for method in PAYMENT_METHODS:
        if method.lower() == payment.lower():
            match = method
    if match is None:
        errors["payment_method"] = "Payment method must be Cash, UPI, Card or Other."
    else:
        clean["payment_method"] = match

    return clean, errors


def validate_budget(month, amount):
    errors = {}
    clean = {}
    try:
        year, mon = parse_month(month)
        clean["month"] = "%04d-%02d" % (year, mon)
    except (TypeError, ValueError):
        errors["month"] = "Please choose a valid month."
    try:
        value = round(float(str(amount).replace(",", "").strip()), 2)
        if value != value or value in (float("inf"), float("-inf")):
            raise ValueError
        if value <= 0:
            errors["amount"] = "Budget must be greater than ₹0."
        elif value > MAX_BUDGET:
            errors["amount"] = "Budget is too large."
        else:
            clean["amount"] = value
    except (TypeError, ValueError):
        errors["amount"] = "Please enter a valid budget amount."
    return clean, errors


# ---------------------------------------------------------------------------
# CRUD (named as in the project report)
# ---------------------------------------------------------------------------
def load_data():
    """Prepare the database at start-up (creates file and tables if missing)."""
    db.init_db()


def add_expense(data):
    """Validate and save a new expense. Returns (expense, errors)."""
    clean, errors = validate_expense(data)
    if errors:
        return None, errors
    new_id = db.insert_expense(clean)
    return db.fetch_expense(new_id), {}


def view_expenses(filters=None):
    return db.fetch_expenses(filters)


def search_expenses(text="", category="", month="", start="", end="", payment="", sort="date_desc"):
    return db.fetch_expenses({
        "search": text, "category": category, "month": month,
        "start": start, "end": end, "payment": payment, "sort": sort,
    })


def edit_expense(expense_id, data):
    """Validate and update. Returns (expense, errors). errors has 'not_found' if missing."""
    if db.fetch_expense(expense_id) is None:
        return None, {"not_found": "Expense not found."}
    clean, errors = validate_expense(data)
    if errors:
        return None, errors
    db.update_expense_row(expense_id, clean)
    return db.fetch_expense(expense_id), {}


def delete_expense(expense_id):
    return db.delete_expense_row(expense_id)


def add_category(name, color=None, icon="tag"):
    """Create a custom category. Returns (category, error_message)."""
    name = str(name or "").strip()
    if not name:
        return None, "Category name cannot be empty."
    if len(name) > 30:
        return None, "Category name must be 30 characters or less."
    for ch in name:
        if not (ch.isalnum() or ch in " &-'"):
            return None, "Use only letters, numbers, spaces, & and -."
    if db.fetch_category_by_name(name):
        return None, "A category called '%s' already exists." % name
    if not color or not (len(color) == 7 and color.startswith("#")):
        count = len(db.fetch_categories())
        color = CUSTOM_COLORS[count % len(CUSTOM_COLORS)]
    new_id = db.insert_category(name, icon or "tag", color)
    for cat in db.fetch_categories():
        if cat["id"] == new_id:
            return cat, None
    return None, "Could not create category."


def set_budget(month, amount):
    clean, errors = validate_budget(month, amount)
    if errors:
        return None, errors
    db.save_budget_row(clean["month"], clean["amount"])
    return check_budget(clean["month"]), {}


# ---------------------------------------------------------------------------
# Totals and budget checking
# ---------------------------------------------------------------------------
def total_of(expenses):
    total = 0.0
    for e in expenses:
        total += e["amount"]
    return round(total, 2)


def category_totals(expenses):
    """{'Food': 1200.0, 'Travel': 300.0, ...}"""
    totals = {}
    for e in expenses:
        totals[e["category"]] = totals.get(e["category"], 0) + e["amount"]
    return totals


def check_budget(month=None):
    """
    Compare spending with the budget for a month.
    status is one of: 'none' (no budget), 'safe', 'warning' (>=80%), 'exceeded' (>100%)
    """
    month = safe_month(month)
    budget = db.fetch_budget_for_month(month)
    spent = total_of(db.fetch_expenses({"month": month}))

    if budget is None:
        return {
            "month": month, "budget": 0, "spent": spent, "remaining": 0,
            "percent": 0, "status": "none", "carried_from": None,
            "message": "No budget set for %s. Set one to get spending alerts." % month_label(month),
            "daily_allowance": None, "days_left": None,
        }

    amount = budget["amount"]
    remaining = round(amount - spent, 2)
    percent = round(spent / amount * 100, 1) if amount else 0

    first, last, days = month_bounds(month)
    now = today()
    days_left = None
    daily_allowance = None
    if first <= now <= last:
        days_left = (last - now).days + 1  # including today
        daily_allowance = float(int(max(remaining, 0) / days_left))

    if percent > 100:
        status = "exceeded"
        message = "You have exceeded your %s budget by %s." % (
            month_label(month), format_inr(-remaining))
    elif percent >= WARNING_PERCENT:
        status = "warning"
        message = "You have used %.0f%% of your budget. Only %s left." % (
            percent, format_inr(remaining))
    else:
        status = "safe"
        message = "You are on track. %s left of your %s budget." % (
            format_inr(remaining), format_inr(amount))

    return {
        "month": month, "budget": amount, "spent": spent, "remaining": remaining,
        "percent": percent, "status": status, "carried_from": budget["carried_from"],
        "message": message, "daily_allowance": daily_allowance, "days_left": days_left,
    }


# ---------------------------------------------------------------------------
# Chart data ("show_chart" in the report)
# ---------------------------------------------------------------------------
def daily_totals(start, end):
    """Dictionary {date_string: total} for every day from start to end (inclusive)."""
    expenses = db.fetch_expenses({"start": start.isoformat(), "end": end.isoformat()})
    totals = {}
    day = start
    while day <= end:
        totals[day.isoformat()] = 0.0
        day += timedelta(days=1)
    for e in expenses:
        if e["date"] in totals:
            totals[e["date"]] += e["amount"]
    return totals


def spending_trend(period="daily"):
    """Labels and values for the dashboard trend chart."""
    now = today()
    labels, values = [], []

    if period == "weekly":
        # last 12 weeks, weeks start on Monday
        this_monday = now - timedelta(days=now.weekday())
        start = this_monday - timedelta(weeks=11)
        totals = daily_totals(start, now)
        for i in range(12):
            week_start = start + timedelta(weeks=i)
            week_total = 0.0
            for d in range(7):
                key = (week_start + timedelta(days=d)).isoformat()
                week_total += totals.get(key, 0)
            labels.append(week_start.strftime("%d %b"))
            values.append(round(week_total, 2))
    elif period == "monthly":
        month = current_month()
        for i in range(11, -1, -1):
            m = shift_month(month, -i)
            labels.append(month_label(m, short=True))
            values.append(total_of(db.fetch_expenses({"month": m})))
    else:
        # daily: last 30 days
        start = now - timedelta(days=29)
        totals = daily_totals(start, now)
        for key, value in totals.items():
            labels.append(parse_date(key).strftime("%d %b"))
            values.append(round(value, 2))

    return {"period": period, "labels": labels, "values": values}


def category_breakdown(expenses, budget_amount=0):
    """List of {category, total, percent, count, color, icon} sorted by total."""
    meta = {}
    for cat in db.fetch_categories():
        meta[cat["name"].lower()] = cat
    totals = category_totals(expenses)
    counts = {}
    for e in expenses:
        counts[e["category"]] = counts.get(e["category"], 0) + 1
    grand_total = total_of(expenses)

    result = []
    for name, total in totals.items():
        info = meta.get(name.lower(), {"color": "#64748B", "icon": "tag"})
        result.append({
            "category": name,
            "total": round(total, 2),
            "count": counts.get(name, 0),
            "percent": round(total / grand_total * 100, 1) if grand_total else 0,
            "budget_percent": round(total / budget_amount * 100, 1) if budget_amount else None,
            "color": info["color"],
            "icon": info["icon"],
        })
    result.sort(key=lambda item: item["total"], reverse=True)
    return result


def monthly_comparison(month=None, count=6):
    """Totals for the last `count` months ending at `month`."""
    month = safe_month(month)
    result = []
    for i in range(count - 1, -1, -1):
        m = shift_month(month, -i)
        budget = db.fetch_budget_for_month(m)
        result.append({
            "month": m,
            "label": month_label(m, short=True),
            "total": total_of(db.fetch_expenses({"month": m})),
            "budget": budget["amount"] if budget else 0,
        })
    return result


# ---------------------------------------------------------------------------
# Reports, insights and tips
# ---------------------------------------------------------------------------
def generate_report(month=None):
    """Build a full monthly report with totals, charts data and insights."""
    month = safe_month(month)
    first, last, days_in_month = month_bounds(month)
    expenses = db.fetch_expenses({"month": month, "sort": "date_asc"})
    total = total_of(expenses)
    budget = check_budget(month)

    # Average daily spending (over the days that have passed in the month)
    elapsed = days_elapsed_in_month(month)
    average_daily = round(total / elapsed, 2) if elapsed else 0

    categories = category_breakdown(expenses, budget["budget"])
    highest = categories[0] if categories else None

    # Day-wise totals for the line chart
    daily = daily_totals(first, last)
    daily_labels = [str(int(k[-2:])) for k in daily]
    daily_values = [round(v, 2) for v in daily.values()]

    highest_day = None
    for key, value in daily.items():
        if value > 0 and (highest_day is None or value > highest_day["total"]):
            highest_day = {"date": key, "total": round(value, 2)}

    biggest_expense = None
    for e in expenses:
        if biggest_expense is None or e["amount"] > biggest_expense["amount"]:
            biggest_expense = e

    # Payment methods
    payments = {}
    for method in PAYMENT_METHODS:
        payments[method] = {"method": method, "total": 0.0, "count": 0}
    for e in expenses:
        p = payments.setdefault(e["payment_method"], {"method": e["payment_method"], "total": 0.0, "count": 0})
        p["total"] = round(p["total"] + e["amount"], 2)
        p["count"] += 1

    # Previous month comparison
    previous_month = shift_month(month, -1)
    previous_total = total_of(db.fetch_expenses({"month": previous_month}))
    change_percent = None
    if previous_total > 0:
        change_percent = round((total - previous_total) / previous_total * 100, 1)

    # Projection for the current month
    projected = None
    if month == current_month() and elapsed:
        projected = round(average_daily * days_in_month)

    report = {
        "month": month,
        "month_label": month_label(month),
        "total": total,
        "transactions": len(expenses),
        "average_daily": average_daily,
        "days_elapsed": elapsed,
        "days_in_month": days_in_month,
        "average_per_transaction": round(total / len(expenses), 2) if expenses else 0,
        "highest_category": highest,
        "highest_day": highest_day,
        "biggest_expense": biggest_expense,
        "categories": categories,
        "payments": list(payments.values()),
        "daily": {"labels": daily_labels, "values": daily_values},
        "comparison": monthly_comparison(month, 6),
        "previous_month": {"month": previous_month, "label": month_label(previous_month),
                           "total": previous_total, "change_percent": change_percent},
        "budget": budget,
        "projected_total": projected,
    }
    report["insights"] = build_insights(report, expenses)
    report["tips"] = saving_tips(report)
    return report


def build_insights(report, expenses):
    """Turn the numbers into friendly sentences."""
    insights = []
    budget = report["budget"]
    highest = report["highest_category"]

    if not expenses:
        insights.append({"type": "info", "icon": "info",
                         "text": "No expenses recorded for %s yet." % report["month_label"]})
        return insights

    if highest:
        if budget["budget"]:
            insights.append({"type": "info", "icon": highest["icon"],
                             "text": "You have spent %.0f%% of your monthly budget on %s." % (
                                 highest["budget_percent"], highest["category"].lower())})
        insights.append({"type": "info", "icon": "trophy",
                         "text": "%s is your highest spending category at %s (%.0f%% of total spending)." % (
                             highest["category"], format_inr(highest["total"]), highest["percent"])})

    if budget["status"] == "exceeded":
        insights.append({"type": "danger", "icon": "siren", "text": budget["message"]})
    elif budget["status"] == "warning":
        insights.append({"type": "warning", "icon": "triangle-alert", "text": budget["message"]})
    elif budget["status"] == "safe":
        insights.append({"type": "success", "icon": "circle-check",
                         "text": "Budget utilization is %.0f%% — %s still available." % (
                             budget["percent"], format_inr(budget["remaining"]))})

    if report["projected_total"] and budget["budget"]:
        difference = report["projected_total"] - budget["budget"]
        if difference > 0:
            insights.append({"type": "warning", "icon": "trending-up",
                             "text": "At this pace you will spend about %s this month — %s over budget." % (
                                 format_inr(report["projected_total"]), format_inr(difference))})
        else:
            insights.append({"type": "success", "icon": "trending-down",
                             "text": "At this pace you will spend about %s this month and save %s." % (
                                 format_inr(report["projected_total"]), format_inr(-difference))})

    if budget["daily_allowance"] is not None and budget["remaining"] > 0:
        insights.append({"type": "info", "icon": "wallet",
                         "text": "To stay within budget, keep daily spending under %s for the next %d day%s." % (
                             format_inr(budget["daily_allowance"]), budget["days_left"],
                             "" if budget["days_left"] == 1 else "s")})

    change = report["previous_month"]["change_percent"]
    if change is not None:
        if change > 0:
            insights.append({"type": "warning", "icon": "arrow-up-right",
                             "text": "Spending is up %.0f%% compared to %s." % (change, report["previous_month"]["label"])})
        elif change < 0:
            insights.append({"type": "success", "icon": "arrow-down-right",
                             "text": "Great! Spending is down %.0f%% compared to %s." % (-change, report["previous_month"]["label"])})

    # Weekend vs weekday habit
    weekend, weekday = 0.0, 0.0
    for e in expenses:
        if parse_date(e["date"]).weekday() >= 5:
            weekend += e["amount"]
        else:
            weekday += e["amount"]
    if report["total"] and weekend / report["total"] >= 0.4:
        insights.append({"type": "info", "icon": "calendar-days",
                         "text": "%.0f%% of your spending happens on weekends." % (weekend / report["total"] * 100)})

    # Most used payment method
    used = [p for p in report["payments"] if p["count"] > 0]
    if used:
        top = max(used, key=lambda p: p["count"])
        insights.append({"type": "info", "icon": "credit-card",
                         "text": "%s is your most used payment method (%d transaction%s)." % (
                             top["method"], top["count"], "" if top["count"] == 1 else "s")})

    if report["biggest_expense"]:
        big = report["biggest_expense"]
        insights.append({"type": "info", "icon": "receipt",
                         "text": "Your biggest single expense was %s on \"%s\"." % (
                             format_inr(big["amount"]), big["description"])})
    return insights


def saving_tips(report):
    """Money-saving suggestions based on where the money goes."""
    tips = []
    percents = {}
    for c in report["categories"]:
        percents[c["category"]] = c["percent"]

    if percents.get("Food", 0) >= 30:
        tips.append({"icon": "utensils", "title": "Cut food delivery",
                     "text": "Food is %.0f%% of your spending. Eat at the mess/canteen more and keep delivery apps for weekends only." % percents["Food"]})
    if percents.get("Entertainment", 0) >= 15:
        tips.append({"icon": "clapperboard", "title": "Audit subscriptions",
                     "text": "Entertainment is %.0f%%. Share OTT plans with friends and cancel ones you have not used this month." % percents["Entertainment"]})
    if percents.get("Travel", 0) >= 20:
        tips.append({"icon": "bus", "title": "Travel smarter",
                     "text": "Travel is %.0f%%. A monthly metro/bus pass, student concessions or carpooling can save a lot." % percents["Travel"]})
    if percents.get("Shopping", 0) >= 20:
        tips.append({"icon": "shopping-bag", "title": "Use the 48-hour rule",
                     "text": "Shopping is %.0f%%. Wait 48 hours before buying anything non-essential — most urges pass." % percents["Shopping"]})
    if percents.get("Bills", 0) >= 25:
        tips.append({"icon": "receipt", "title": "Review your plans",
                     "text": "Bills are %.0f%%. Check if a cheaper recharge or shared Wi-Fi plan works for you." % percents["Bills"]})

    budget = report["budget"]
    if budget["status"] == "none":
        tips.append({"icon": "target", "title": "Set a monthly budget",
                     "text": "Students who set a budget at the start of the month overspend far less. Set yours on the Budget page."})
    elif budget["status"] in ("warning", "exceeded"):
        tips.append({"icon": "shield-alert", "title": "Go into saving mode",
                     "text": "Pause non-essential spending (shopping, outings) until next month's allowance arrives."})

    general = [
        {"icon": "piggy-bank", "title": "Pay yourself first",
         "text": "Move 10% of your allowance into savings on the day you receive it."},
        {"icon": "badge-percent", "title": "Use student discounts",
         "text": "Spotify, Amazon Prime, Apple, Adobe and many cafés offer student pricing — always ask."},
        {"icon": "coffee", "title": "Watch the small stuff",
         "text": "A ₹60 coffee every day is ₹1,800 a month. Small daily habits add up fast."},
        {"icon": "notebook-pen", "title": "Log every expense",
         "text": "Record expenses the moment you pay. Use Quick Add (the + button) — it takes 5 seconds."},
    ]
    for tip in general:
        if len(tips) >= 5:
            break
        tips.append(tip)
    return tips


# ---------------------------------------------------------------------------
# Dashboard, calendar, notifications
# ---------------------------------------------------------------------------
def dashboard_summary():
    month = current_month()
    now = today()
    month_expenses = db.fetch_expenses({"month": month})
    today_expenses = db.fetch_expenses({"date": now.isoformat()})
    budget = check_budget(month)
    categories = category_breakdown(month_expenses, budget["budget"])

    yesterday_total = total_of(db.fetch_expenses({"date": (now - timedelta(days=1)).isoformat()}))
    last_month_total = total_of(db.fetch_expenses({"month": shift_month(month, -1)}))
    month_total = total_of(month_expenses)

    report = generate_report(month)
    return {
        "month": month,
        "month_label": month_label(month),
        "today": now.isoformat(),
        "month_total": month_total,
        "last_month_total": last_month_total,
        "today_total": total_of(today_expenses),
        "today_count": len(today_expenses),
        "yesterday_total": yesterday_total,
        "transactions": len(month_expenses),
        "all_time_transactions": db.count_expenses(),
        "budget": budget,
        "categories": categories,
        "highest_category": categories[0] if categories else None,
        "average_daily": report["average_daily"],
        "recent": db.fetch_expenses({"limit": 6}),
        "insights": report["insights"][:4],
        "tips": report["tips"][:3],
        "monthly_overview": monthly_comparison(month, 6),
    }


def calendar_data(month=None):
    """Totals for every day of a month, for the calendar view."""
    month = safe_month(month)
    first, last, days = month_bounds(month)
    expenses = db.fetch_expenses({"month": month, "sort": "date_asc"})
    days_list = []
    by_day = {}
    for e in expenses:
        entry = by_day.setdefault(e["date"], {"total": 0.0, "count": 0, "categories": {}})
        entry["total"] = round(entry["total"] + e["amount"], 2)
        entry["count"] += 1
        entry["categories"][e["category"]] = entry["categories"].get(e["category"], 0) + e["amount"]

    highest = 0
    for value in by_day.values():
        highest = max(highest, value["total"])

    for d in range(1, days + 1):
        key = date(first.year, first.month, d).isoformat()
        info = by_day.get(key, {"total": 0, "count": 0, "categories": {}})
        top = None
        if info["categories"]:
            top = max(info["categories"], key=lambda name: info["categories"][name])
        days_list.append({"date": key, "day": d, "total": info["total"],
                          "count": info["count"], "top_category": top})

    budget = check_budget(month)
    daily_target = round(budget["budget"] / days, 2) if budget["budget"] else 0
    return {
        "month": month, "month_label": month_label(month),
        "first_weekday": first.weekday(),  # 0 = Monday
        "days": days_list, "highest": highest,
        "total": total_of(expenses), "daily_target": daily_target,
        "today": today().isoformat(),
    }


def get_notifications():
    """Budget warnings and helpful reminders for the bell icon."""
    notes = []
    budget = check_budget(current_month())
    if budget["status"] == "exceeded":
        notes.append({"level": "danger", "icon": "siren", "title": "Budget exceeded",
                      "message": budget["message"]})
    elif budget["status"] == "warning":
        notes.append({"level": "warning", "icon": "triangle-alert", "title": "80% of budget used",
                      "message": budget["message"]})
    elif budget["status"] == "none":
        notes.append({"level": "info", "icon": "target", "title": "No budget set",
                      "message": budget["message"]})

    if budget["status"] != "none" and budget["carried_from"]:
        notes.append({"level": "info", "icon": "repeat", "title": "Budget carried forward",
                      "message": "Using your %s budget of %s for this month." % (
                          month_label(budget["carried_from"]), format_inr(budget["budget"]))})

    today_list = db.fetch_expenses({"date": today().isoformat()})
    if budget["daily_allowance"] and today_list:
        spent_today = total_of(today_list)
        if spent_today > budget["daily_allowance"] * 1.5 and budget["remaining"] > 0:
            notes.append({"level": "warning", "icon": "flame", "title": "High spending today",
                          "message": "You spent %s today, more than your daily limit of %s." % (
                              format_inr(spent_today), format_inr(budget["daily_allowance"]))})
    if not today_list and db.count_expenses() > 0:
        notes.append({"level": "info", "icon": "pencil-line", "title": "Nothing logged today",
                      "message": "Spent anything today? Use Quick Add to record it in seconds."})
    return notes


# ---------------------------------------------------------------------------
# Demo data (so the app can be demonstrated straight away)
# ---------------------------------------------------------------------------
DEMO_ITEMS = {
    "Food": [("Lunch at canteen", 60, 140), ("Coffee with friends", 80, 220), ("Pizza night", 250, 520),
             ("Swiggy dinner order", 180, 420), ("Maggi and chai", 30, 70), ("Breakfast at mess", 40, 90),
             ("Momos and juice", 90, 180), ("Groceries from Blinkit", 150, 450)],
    "Travel": [("Metro card recharge", 200, 500), ("Auto to college", 40, 120), ("Uber to station", 150, 380),
               ("Bus ticket home", 250, 650), ("Petrol for scooty", 150, 300), ("Rapido ride", 40, 110)],
    "Education": [("Stationery and pens", 40, 180), ("Printout for assignment", 20, 90),
                  ("Notebook set", 120, 260), ("Udemy Python course", 399, 599), ("Reference books", 300, 750)],
    "Entertainment": [("Netflix subscription", 149, 199), ("Movie at PVR", 250, 450),
                      ("Gaming top-up", 99, 299), ("Spotify premium", 59, 119), ("Bowling outing", 300, 600)],
    "Bills": [("Mobile recharge Jio", 239, 349), ("Hostel laundry", 150, 300), ("WiFi share", 200, 400)],
    "Shopping": [("T-shirt from Myntra", 399, 799), ("Earphones on Amazon", 499, 1299),
                 ("Shoes at mall", 999, 1999), ("Birthday gift", 300, 800)],
    "Health": [("Medicines from pharmacy", 80, 260), ("Gym membership", 600, 1000), ("Doctor checkup", 300, 600)],
    "Others": [("Hair cut", 100, 250), ("Donation", 50, 200), ("Misc. items", 50, 200)],
}

DEMO_WEIGHTS = {"Food": 52, "Travel": 13, "Education": 8, "Entertainment": 9,
                "Bills": 4, "Shopping": 6, "Health": 4, "Others": 4}
DEMO_BUDGETS = [24000.0, 20000.0, 15000.0, 19000.0]  # oldest month first


def generate_demo_data(months=4):
    """Fill the database with realistic student expenses for the last few months."""
    rng = random.Random(42)
    now = today()
    start_month = shift_month(current_month(), -(months - 1))
    first, _, _ = month_bounds(start_month)

    categories = list(DEMO_WEIGHTS.keys())
    weights = [DEMO_WEIGHTS[c] for c in categories]
    rows = []
    day = first
    while day <= now:
        per_day = rng.choice([0, 1, 1, 2, 2, 2, 3, 3, 4])
        if day.weekday() >= 5:
            per_day += 1
        for _ in range(per_day):
            category = rng.choices(categories, weights=weights)[0]
            description, low, high = rng.choice(DEMO_ITEMS[category])
            amount = rng.randrange(low, high + 1)
            if amount > 100:
                amount = int(round(amount / 10.0) * 10)
            method = rng.choices(PAYMENT_METHODS, weights=[25, 60, 12, 3])[0]
            rows.append({"amount": float(amount), "category": category, "date": day.isoformat(),
                         "description": description, "payment_method": method})
        day += timedelta(days=1)

    db.insert_many_expenses(rows)
    for i in range(months):
        m = shift_month(current_month(), -(months - 1) + i)
        db.save_budget_row(m, DEMO_BUDGETS[i % len(DEMO_BUDGETS)])
    return len(rows)
