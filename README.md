# Smart Expense Tracker 💰

A web app that helps college students on a fixed monthly allowance track their expenses, manage a budget and get warned before they overspend.

**Course:** Computational Thinking and Programming, Semester 1
**Team:** Shreyansh Soumitra, Kartik Chauhan, Tanisha, Harshit Kumar, Anushka Sinha

**Built with:** Python (Flask), SQLite, HTML, CSS, JavaScript, Chart.js. It works fully offline. No paid APIs, no sign-up.

---

## Run it on your MacBook (5 minutes)

### Step 1: Check Python
Open **Terminal** (press `Cmd + Space`, type *Terminal*, press Enter) and run:

```bash
python3 --version
```

You should see `Python 3.9` or newer.
If you get an error, install Python from https://www.python.org/downloads/ and open a new Terminal window.

### Step 2: Open the project in VS Code
1. Unzip `smart_expense_tracker.zip` (double-click it in Finder).
2. Open VS Code, then choose **File → Open Folder…** and pick the `smart_expense_tracker` folder.
3. Open the built-in terminal with **Terminal → New Terminal** (or press `` Ctrl + ` ``).

### Step 3: Set up (first time only)
Type these commands in the VS Code terminal, one line at a time:

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

You will see `(venv)` at the start of the terminal line. That means it worked.

### Step 4: Start the app
```bash
python3 app.py
```

Now open **http://127.0.0.1:5050** in Safari or Chrome.

To stop the app, click in the terminal and press `Ctrl + C`.

### Next time
You only need two commands:
```bash
source venv/bin/activate
python3 app.py
```

**Shortcut:** in Terminal, run `./run.sh` from the project folder. It sets everything up and starts the app in one go.
**In VS Code:** press `F5` and choose *Run Smart Expense Tracker (web)* (needs the Python extension).

---

## Demo tips for the presentation
- **Sample data:** on an empty tracker, click **Load sample data** on the Dashboard (or in Settings). You get 4 months of realistic student expenses and budgets, so every chart has data.
- **Start fresh:** go to **Settings → Clear data**, then type `DELETE`.
- **Quick add:** click the yellow **Quick add** button or press **N** on any page.
- **Smart category:** type "pizza", "metro", "Netflix" or "books" in the description and watch the category get picked for you.
- **Budget alerts:** set a small budget (for example ₹2,000) and add expenses. You'll see a warning at 80% and a critical alert above 100%.
- **Terminal version:** run `python3 cli.py` for the menu-driven version planned in Section 5.3 of the report. It uses the same database as the website.

---

## Features

| Area | What it does |
|---|---|
| **Dashboard** | Safe-to-spend per day, monthly total, remaining budget, today's spending, transaction count, highest category, recent transactions, insights |
| **Add expense** | Amount (₹), category, date, description, payment method (Cash / UPI / Card / Other), live preview and budget impact |
| **Smart category** | Suggests a category from keywords in the description. You can always change it |
| **Custom categories** | Create your own (e.g. Hostel) with a colour. Deleting one moves its expenses to *Others* |
| **Expenses** | View, search, filter by month / date range / category / payment, sort by date or amount, edit, delete |
| **Budget** | Set a budget per month, see % used, a progress bar and ring, 80% warning, over-budget alert. Last budget carries forward automatically |
| **Reports** | Total, average daily spending, highest category, budget use, category table, payment methods, month comparison, insights, money-saving tips |
| **Charts (Chart.js)** | Pie chart (categories), bar chart (monthly spending), line chart (daily trend) — all from real database data |
| **Calendar** | Month view with a spending heatmap. Click a day to see or add expenses |
| **Downloads** | Export expenses to CSV, download a monthly report (CSV), printable report (Save as PDF) |
| **Notifications** | Bell icon with budget warnings and reminders, plus pop-up alerts when you cross 80% or 100% |
| **Look and feel** | Light and dark mode, responsive on laptop, tablet and phone |

### Validation rules
- Amount must be a number greater than ₹0 (and at most ₹10,00,000).
- Date must be a real date, not in the future.
- Description cannot be empty (max 120 characters).
- Category must exist. Payment method must be Cash, UPI, Card or Other.
- Rules are checked in the browser **and** again in Python, so bad data can never reach the database.

---

## Folder structure

```
smart_expense_tracker/
├── app.py              ← Flask web server: pages + JSON API + downloads
├── tracker.py          ← Core logic: validation, smart categories, budget checks, reports, insights
├── database.py         ← All SQLite code (creates the database automatically)
├── cli.py              ← Menu-driven terminal version (Section 5.3 of the report)
├── requirements.txt    ← Python packages (just Flask)
├── run.sh              ← One-command start for macOS
├── README.md
├── database/
│   └── expenses.db     ← Created automatically on first run (your saved data)
├── templates/          ← HTML pages (Jinja templates)
│   ├── base.html           shared layout: sidebar, top bar, quick-add, modals
│   ├── dashboard.html
│   ├── add_expense.html
│   ├── expenses.html
│   ├── budget.html
│   ├── reports.html
│   ├── calendar.html
│   ├── settings.html
│   ├── print_report.html   printable monthly report
│   └── 404.html
├── static/
│   ├── css/style.css   ← All styling (light + dark theme, responsive)
│   ├── js/             ← One script per page + app.js (shared) + icons.js
│   ├── vendor/         ← Chart.js (bundled, works offline)
│   ├── fonts/          ← Bricolage Grotesque + Instrument Sans (bundled)
│   └── img/favicon.svg
├── tests/test_app.py   ← 20 automated tests
└── .vscode/            ← Run configs for VS Code (press F5)
```

### How the report's planned functions map to the code (`tracker.py`)

| Function in report | Where it is |
|---|---|
| `load_data()` | `tracker.load_data()` → creates/opens the SQLite database |
| `save_data()` | Every change is saved straight to SQLite (`database.py`) |
| `add_expense()` | `tracker.add_expense()` |
| `view_expenses()` / `search_expenses()` | `tracker.view_expenses()`, `tracker.search_expenses()` |
| `edit_expense()` / `delete_expense()` | `tracker.edit_expense()`, `tracker.delete_expense()` |
| `set_budget()` / `check_budget()` | `tracker.set_budget()`, `tracker.check_budget()` |
| `suggest_category()` | `tracker.suggest_category()` |
| `generate_report()` | `tracker.generate_report()` (+ `build_insights()`, `saving_tips()`) |
| `show_chart()` | Chart.js charts in the browser; text chart in `cli.py` |
| `main()` | `cli.py → main()` (terminal) and `app.py` (web) |

Python concepts used: variables, conditionals, `for`/`while` loops, functions, lists, dictionaries, string formatting, file/database handling, `try`/`except`, and the `datetime` module.

---

## Run the tests

```bash
source venv/bin/activate
python3 -m unittest discover tests -v
```

The tests cover the testing plan from Section 6.5: valid entries, negative and zero amounts, wrong dates, empty descriptions, a missing database file, and many records. They use a temporary database, so your data is safe.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `command not found: python3` | Install Python from python.org, then open a new Terminal |
| `No module named flask` | Run `source venv/bin/activate` first, then `pip install -r requirements.txt` |
| `Address already in use` | Another copy is running. Close it, or run `PORT=5051 python3 app.py` and open port 5051 |
| Page looks unstyled after an update | Press `Cmd + Shift + R` in the browser to hard-refresh |
| Want to reset everything | Settings → Clear data, or stop the app and delete `database/expenses.db` |

> Why port 5050 and not 5000? On macOS, port 5000 is used by AirPlay Receiver, so Flask's default port often fails on Macs.
