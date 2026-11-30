"""
cli.py
------
Menu-driven terminal version of the Smart Expense Tracker,
exactly as planned in Section 5.3 of our project report.

It uses the SAME database as the web app, so anything you add here
shows up on the website too (and the other way round).

Run it with:   python3 cli.py
"""

import tracker
import database as db

LINE = "-" * 78


def ask(prompt, default=None):
    """input() that shows a default value and returns it if the user presses Enter."""
    suffix = " [%s]" % default if default not in (None, "") else ""
    value = input("%s%s: " % (prompt, suffix)).strip()
    return value if value else (default or "")


def pause():
    input("\nPress Enter to continue...")


def print_table(expenses):
    if not expenses:
        print("  No expenses found.")
        return
    print(LINE)
    print("  %-4s %-11s %-14s %-28s %-6s %12s" % ("ID", "Date", "Category", "Description", "Paid", "Amount"))
    print(LINE)
    for e in expenses:
        print("  %-4d %-11s %-14s %-28s %-6s %12s" % (
            e["id"], e["date"], e["category"][:14], e["description"][:28],
            e["payment_method"], tracker.format_inr(e["amount"], True)))
    print(LINE)
    print("  %d expense(s)   Total: %s" % (len(expenses), tracker.format_inr(tracker.total_of(expenses))))


def choose_category(description, default=None):
    categories = [c["name"] for c in db.fetch_categories()]
    suggestion = tracker.suggest_category(description)["category"]
    if suggestion and not default:
        print("  Smart suggestion: %s" % suggestion)
        default = suggestion
    for i, name in enumerate(categories, start=1):
        print("   %d. %s" % (i, name))
    print("   %d. + Create a new category" % (len(categories) + 1))
    while True:
        choice = ask("  Choose category number (Enter to accept default)", default)
        if choice == default and default:
            return default
        try:
            number = int(choice)
            if 1 <= number <= len(categories):
                return categories[number - 1]
            if number == len(categories) + 1:
                name = ask("  New category name")
                category, error = tracker.add_category(name)
                if error:
                    print("  ! " + error)
                    continue
                print("  Created '%s'." % category["name"])
                return category["name"]
        except ValueError:
            pass
        print("  ! Please type a number from the list.")


def collect_expense(existing=None):
    """Ask for all fields. Loops until the data is valid."""
    existing = existing or {}
    while True:
        data = {
            "amount": ask("Amount (₹)", existing.get("amount") and "%.2f" % existing["amount"]),
            "date": ask("Date (YYYY-MM-DD)", existing.get("date") or tracker.today().isoformat()),
            "description": ask("Description", existing.get("description")),
        }
        data["category"] = choose_category(data["description"], existing.get("category"))
        data["payment_method"] = ask("Payment method (Cash/UPI/Card/Other)",
                                     existing.get("payment_method") or "UPI")
        clean, errors = tracker.validate_expense(data)
        if not errors:
            return clean
        print("\n  Please fix these problems:")
        for message in errors.values():
            print("   ! " + message)
        print()


def show_budget_alert(month):
    status = tracker.check_budget(month)
    if status["status"] == "exceeded":
        print("\n  🚨 " + status["message"])
    elif status["status"] == "warning":
        print("\n  ⚠️  " + status["message"])


def menu_add():
    print("\n== Add expense ==")
    data = collect_expense()
    expense, errors = tracker.add_expense(data)
    if expense:
        print("\n  ✅ Saved: %s for %s (%s)" % (tracker.format_inr(expense["amount"]),
                                               expense["description"], expense["category"]))
        show_budget_alert(expense["date"][:7])


def menu_view():
    print("\n== All expenses ==")
    print_table(tracker.view_expenses())


def menu_search():
    print("\n== Search / filter ==  (press Enter to skip any filter)")
    text = ask("Search text")
    category = ask("Category")
    month = ask("Month (YYYY-MM)")
    start = ask("From date (YYYY-MM-DD)")
    end = ask("To date (YYYY-MM-DD)")
    sort = ask("Sort by: 1) newest 2) oldest 3) highest amount 4) lowest amount", "1")
    sort_map = {"1": "date_desc", "2": "date_asc", "3": "amount_desc", "4": "amount_asc"}
    print_table(tracker.search_expenses(text, category, month, start, end, "", sort_map.get(sort, "date_desc")))


def menu_edit_delete():
    print("\n== Edit or delete ==")
    print_table(tracker.view_expenses({"limit": 15}))
    try:
        expense_id = int(ask("Enter expense ID"))
    except ValueError:
        print("  ! Invalid ID.")
        return
    expense = db.fetch_expense(expense_id)
    if expense is None:
        print("  ! Expense not found.")
        return
    action = ask("Type E to edit or D to delete").upper()
    if action == "E":
        data = collect_expense(expense)
        updated, errors = tracker.edit_expense(expense_id, data)
        if updated:
            print("  ✅ Expense updated.")
    elif action == "D":
        if ask("Are you sure? (y/n)", "n").lower() == "y":
            tracker.delete_expense(expense_id)
            print("  🗑️  Expense deleted.")
    else:
        print("  Nothing changed.")


def menu_budget():
    print("\n== Set monthly budget ==")
    month = ask("Month (YYYY-MM)", tracker.current_month())
    amount = ask("Budget amount (₹)")
    status, errors = tracker.set_budget(month, amount)
    if errors:
        for message in errors.values():
            print("  ! " + message)
        return
    print("  ✅ Budget saved. " + status["message"])


def progress_bar(percent, width=30):
    filled = int(min(percent, 100) / 100 * width)
    return "[" + "#" * filled + "." * (width - filled) + "] %.0f%%" % percent


def menu_report():
    month = ask("\nMonth for report (YYYY-MM)", tracker.current_month())
    report = tracker.generate_report(month)
    b = report["budget"]
    print("\n" + LINE)
    print("  MONTHLY REPORT — %s" % report["month_label"])
    print(LINE)
    print("  Total spending      : %s" % tracker.format_inr(report["total"]))
    print("  Transactions        : %d" % report["transactions"])
    print("  Average per day     : %s" % tracker.format_inr(report["average_daily"]))
    if report["highest_category"]:
        print("  Highest category    : %s (%s)" % (report["highest_category"]["category"],
                                                   tracker.format_inr(report["highest_category"]["total"])))
    if b["budget"]:
        print("  Budget              : %s" % tracker.format_inr(b["budget"]))
        print("  Budget used         : %s" % progress_bar(b["percent"]))
        print("  Remaining           : %s" % tracker.format_inr(b["remaining"]))
    print("\n  Category-wise spending")
    for c in report["categories"]:
        print("   %-14s %12s  %5.1f%%" % (c["category"], tracker.format_inr(c["total"]), c["percent"]))
    print("\n  Insights")
    for item in report["insights"]:
        print("   • " + item["text"])
    print("\n  Money-saving tips")
    for tip in report["tips"][:3]:
        print("   • %s: %s" % (tip["title"], tip["text"]))
    print(LINE)


def menu_chart():
    """Text bar chart in the terminal (the website has full Chart.js charts)."""
    month = ask("\nMonth for chart (YYYY-MM)", tracker.current_month())
    report = tracker.generate_report(month)
    if not report["categories"]:
        print("  No data for this month.")
        return
    print("\n  Category-wise spending — %s\n" % report["month_label"])
    biggest = report["categories"][0]["total"]
    for c in report["categories"]:
        bar = "█" * max(1, int(c["total"] / biggest * 40))
        print("  %-14s %s %s" % (c["category"], bar, tracker.format_inr(c["total"])))
    print("\n  Tip: run 'python3 app.py' to see interactive charts in your browser.")


def main():
    tracker.load_data()
    actions = {
        "1": menu_add, "2": menu_view, "3": menu_search, "4": menu_edit_delete,
        "5": menu_budget, "6": menu_report, "7": menu_chart,
    }
    while True:
        print("\n" + "=" * 40)
        print("   💰 SMART EXPENSE TRACKER")
        print("=" * 40)
        status = tracker.check_budget()
        if status["budget"]:
            print("  This month: %s of %s  %s" % (tracker.format_inr(status["spent"]),
                                                tracker.format_inr(status["budget"]),
                                                progress_bar(status["percent"], 12)))
        print("  1. Add expense")
        print("  2. View all expenses")
        print("  3. Search / filter expenses")
        print("  4. Edit or delete an expense")
        print("  5. Set monthly budget")
        print("  6. View summary and reports")
        print("  7. Show spending chart")
        print("  8. Exit")
        choice = input("\nChoose an option (1-8): ").strip()
        if choice == "8":
            print("Goodbye! Your data is saved. 👋")
            break
        action = actions.get(choice)
        if action is None:
            print("  ! Please choose a number from 1 to 8.")
            continue
        try:
            action()
        except (KeyboardInterrupt, EOFError):
            print("\n  Cancelled.")
        except Exception as error:  # keep the menu running even if something fails
            print("  ! Something went wrong: %s" % error)
        pause()


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("\nGoodbye! Your data is saved. 👋")
