# Smart Expense Tracker 💰

A full-stack personal finance web and command-line application built to help college students living on a fixed monthly allowance monitor daily spending, manage budgets, and avoid overspending before the month ends. Built with Python (Flask) and SQLite on the backend alongside HTML, CSS, JavaScript, and Chart.js on the frontend, the application works completely offline with zero external APIs, cloud dependencies, or sign-ups.

---

## ✨ Key Features

- **Dashboard & Daily Safe-to-Spend:** View monthly spending, remaining budget, daily safe-to-spend allowance, today's expenses, transaction counts, and recent activity at a glance.
- **Smart Auto-Categorization:** Automatically suggests categories from keywords in the expense description (e.g., *Swiggy*, *metro*, *Netflix*, *books*) while allowing custom user-created categories.
- **Dual-Layer Input Validation:** Enforces strict validation in both JavaScript and Python—blocking negative/zero amounts, future dates, empty descriptions, and unknown categories before data reaches SQLite.
- **Dynamic Monthly Budgets:** Set monthly spending limits that automatically carry forward to future months, with real-time warnings at **80%** utilization and critical alerts above **100%**.
- **Interactive Charts & Analytics:** Visualizes expenses using Chart.js category pie charts, 6-month comparison bar charts, daily spending trend lines, and a monthly spending heatmap calendar.
- **Automated Insights & Saving Tips:** Generates plain-English spending summaries, weekend vs. weekday spending breakdowns, and actionable money-saving tips.
- **Reports & Exports:** Export filtered transactions or full monthly reports to CSV, or generate clean printable reports (Save as PDF).
- **Dual Interface (Web + CLI):** Includes both a responsive web app (`app.py`) with light/dark mode and a menu-driven terminal app (`cli.py`) sharing the exact same SQLite database.

---

## 🛠️ Tech Stack

- **Backend:** Python 3, Flask
- **Database:** SQLite3 (`database/expenses.db`, auto-initialized on first run)
- **Frontend:** HTML5 (Jinja2 templates), CSS3 (Responsive Light/Dark themes), Vanilla JavaScript, Chart.js (bundled offline)
- **Testing:** Python `unittest` (20 automated tests)

---

## 🚀 Getting Started

### 1. Clone the Repository
```bash
git clone https://github.com/thund-shrey/Smart-Expense-Tracker-.git
cd Smart-Expense-Tracker-
```

### 2. Create & Activate a Virtual Environment

**On Windows (PowerShell / Command Prompt):**
```powershell
python -m venv venv
venv\Scripts\activate
```

**On macOS / Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```
*(Shortcut for macOS/Linux: run `./run.sh` to automatically set up the environment and launch the app.)*

### 3. Install Dependencies
```bash
pip install -r requirements.txt
```

### 4. Run the Application

**Start the Web App:**
```bash
python app.py
```
Open **http://127.0.0.1:5050** in your browser. *(Port 5050 is used by default to avoid conflicts with macOS AirPlay Receiver on port 5000.)*

**Start the Terminal (CLI) Version:**
```bash
python cli.py
```

---

## 💡 Demo & Testing

- **Load Sample Data:** On an empty dashboard, click **Load sample data** (or go to **Settings**) to populate 4 months of realistic student expenses and budgets for instant chart previews.
- **Reset Database:** Go to **Settings → Clear data** and type `DELETE` to wipe all entries and start fresh.
- **Run Automated Tests:**
  ```bash
  python -m unittest discover tests -v
  ```
  All 20 unit tests run against an isolated temporary database so your saved data remains untouched.

---

## 📂 Project Structure

```text
Smart-Expense-Tracker-/
├── app.py              # Flask web server, routes, JSON API & CSV/PDF exports
├── tracker.py          # Core business logic, validation, smart categories & analytics
├── database.py         # SQLite schema initialization & CRUD queries
├── cli.py              # Menu-driven terminal interface
├── requirements.txt    # Python dependencies (Flask)
├── run.sh              # One-command launcher for macOS/Linux
├── database/           # Auto-created SQLite database folder (expenses.db)
├── templates/          # Jinja2 HTML pages (dashboard, expenses, budget, reports, calendar, settings)
├── static/             # CSS styles, page-specific JS scripts, offline Chart.js & fonts
└── tests/              # Automated unit test suite (test_app.py)
```

---

## 🎓 Course & Team Credits

- **Course:** Computational Thinking and Programming — Semester 1
- **Team Members:**
  - Shreyansh Soumitra
  - Kartik Chauhan
  - Tanisha
  - Harshit Kumar
  - Anushka Sinha