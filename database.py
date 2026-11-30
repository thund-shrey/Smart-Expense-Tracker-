"""
database.py
-----------
Everything that talks to the SQLite database lives in this file.

The database file (database/expenses.db) is created automatically the
first time the app runs, together with the default categories.

Tables
  categories : id, name, icon, color, is_default
  expenses   : id, amount, category, date, description, payment_method, created_at
  budgets    : month (YYYY-MM), amount
"""

import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_FOLDER = os.path.join(BASE_DIR, "database")
DB_PATH = os.path.join(DB_FOLDER, "expenses.db")

# (name, icon, colour) for the 8 predefined categories from the project report
DEFAULT_CATEGORIES = [
    ("Food", "utensils", "#F97316"),
    ("Travel", "bus", "#0EA5E9"),
    ("Education", "graduation-cap", "#8B5CF6"),
    ("Entertainment", "clapperboard", "#EC4899"),
    ("Bills", "receipt", "#EAB308"),
    ("Shopping", "shopping-bag", "#14B8A6"),
    ("Health", "heart-pulse", "#EF4444"),
    ("Others", "package", "#64748B"),
]

# Sort options the user can pick on the Expenses page
SORT_OPTIONS = {
    "date_desc": "date DESC, id DESC",
    "date_asc": "date ASC, id ASC",
    "amount_desc": "amount DESC, date DESC",
    "amount_asc": "amount ASC, date DESC",
}


# ---------------------------------------------------------------------------
# Connection and setup
# ---------------------------------------------------------------------------
def get_connection():
    """Open a connection to the database (creates the folder if needed)."""
    folder = os.path.dirname(DB_PATH)
    if folder:
        os.makedirs(folder, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row  # lets us read columns by name
    return conn


def init_db():
    """Create the tables and default categories if they do not exist yet."""
    conn = get_connection()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS categories (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                name        TEXT NOT NULL UNIQUE COLLATE NOCASE,
                icon        TEXT NOT NULL DEFAULT 'tag',
                color       TEXT NOT NULL DEFAULT '#64748B',
                is_default  INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS expenses (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                amount          REAL NOT NULL CHECK (amount > 0),
                category        TEXT NOT NULL,
                date            TEXT NOT NULL,
                description     TEXT NOT NULL,
                payment_method  TEXT NOT NULL DEFAULT 'Cash',
                created_at      TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
            );

            CREATE TABLE IF NOT EXISTS budgets (
                month   TEXT PRIMARY KEY,
                amount  REAL NOT NULL CHECK (amount > 0)
            );

            CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date);
            CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
            """
        )
        for name, icon, color in DEFAULT_CATEGORIES:
            conn.execute(
                "INSERT OR IGNORE INTO categories (name, icon, color, is_default) VALUES (?, ?, ?, 1)",
                (name, icon, color),
            )
        conn.commit()
    finally:
        conn.close()


def row_to_dict(row):
    """Convert a sqlite3.Row into a normal Python dictionary."""
    return dict(row) if row is not None else None


# ---------------------------------------------------------------------------
# Expenses
# ---------------------------------------------------------------------------
def fetch_expenses(filters=None):
    """
    Return a list of expense dictionaries.

    filters (all optional):
      search   - text to look for in description or category
      category - exact category name
      payment  - payment method
      month    - 'YYYY-MM'
      start    - 'YYYY-MM-DD' (inclusive)
      end      - 'YYYY-MM-DD' (inclusive)
      date     - one exact day 'YYYY-MM-DD'
      sort     - one of SORT_OPTIONS
      limit    - maximum number of rows
    """
    filters = filters or {}
    conditions = []
    params = []

    if filters.get("search"):
        conditions.append("(description LIKE ? OR category LIKE ? OR payment_method LIKE ?)")
        text = "%" + filters["search"].strip() + "%"
        params.extend([text, text, text])
    if filters.get("category"):
        conditions.append("category = ? COLLATE NOCASE")
        params.append(filters["category"])
    if filters.get("payment"):
        conditions.append("payment_method = ?")
        params.append(filters["payment"])
    if filters.get("month"):
        conditions.append("substr(date, 1, 7) = ?")
        params.append(filters["month"])
    if filters.get("date"):
        conditions.append("date = ?")
        params.append(filters["date"])
    if filters.get("start"):
        conditions.append("date >= ?")
        params.append(filters["start"])
    if filters.get("end"):
        conditions.append("date <= ?")
        params.append(filters["end"])

    sql = "SELECT * FROM expenses"
    if conditions:
        sql += " WHERE " + " AND ".join(conditions)
    sql += " ORDER BY " + SORT_OPTIONS.get(filters.get("sort"), SORT_OPTIONS["date_desc"])

    limit = filters.get("limit")
    if limit:
        sql += " LIMIT ?"
        params.append(int(limit))

    conn = get_connection()
    try:
        rows = conn.execute(sql, params).fetchall()
    finally:
        conn.close()
    return [row_to_dict(r) for r in rows]


def fetch_expense(expense_id):
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM expenses WHERE id = ?", (expense_id,)).fetchone()
    finally:
        conn.close()
    return row_to_dict(row)


def insert_expense(expense):
    """Insert one expense dict and return its new id."""
    conn = get_connection()
    try:
        cursor = conn.execute(
            "INSERT INTO expenses (amount, category, date, description, payment_method) "
            "VALUES (?, ?, ?, ?, ?)",
            (expense["amount"], expense["category"], expense["date"],
             expense["description"], expense["payment_method"]),
        )
        conn.commit()
        return cursor.lastrowid
    finally:
        conn.close()


def insert_many_expenses(expenses):
    """Insert a list of expense dicts in one go (used for demo data)."""
    conn = get_connection()
    try:
        conn.executemany(
            "INSERT INTO expenses (amount, category, date, description, payment_method) "
            "VALUES (:amount, :category, :date, :description, :payment_method)",
            expenses,
        )
        conn.commit()
    finally:
        conn.close()


def update_expense_row(expense_id, expense):
    """Update an expense. Returns True if a row was changed."""
    conn = get_connection()
    try:
        cursor = conn.execute(
            "UPDATE expenses SET amount = ?, category = ?, date = ?, description = ?, "
            "payment_method = ? WHERE id = ?",
            (expense["amount"], expense["category"], expense["date"],
             expense["description"], expense["payment_method"], expense_id),
        )
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


def delete_expense_row(expense_id):
    """Delete an expense. Returns True if a row was deleted."""
    conn = get_connection()
    try:
        cursor = conn.execute("DELETE FROM expenses WHERE id = ?", (expense_id,))
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


def count_expenses():
    conn = get_connection()
    try:
        return conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0]
    finally:
        conn.close()


def first_expense_date():
    conn = get_connection()
    try:
        row = conn.execute("SELECT MIN(date) FROM expenses").fetchone()
        return row[0]
    finally:
        conn.close()


def months_with_expenses():
    """List of 'YYYY-MM' strings that have at least one expense, newest first."""
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT DISTINCT substr(date, 1, 7) AS m FROM expenses ORDER BY m DESC"
        ).fetchall()
    finally:
        conn.close()
    return [r["m"] for r in rows]


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------
def fetch_categories():
    conn = get_connection()
    try:
        rows = conn.execute(
            "SELECT c.*, (SELECT COUNT(*) FROM expenses e WHERE e.category = c.name COLLATE NOCASE) "
            "AS expense_count FROM categories c ORDER BY c.is_default DESC, c.id ASC"
        ).fetchall()
    finally:
        conn.close()
    return [row_to_dict(r) for r in rows]


def fetch_category_by_name(name):
    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM categories WHERE name = ? COLLATE NOCASE", (name,)
        ).fetchone()
    finally:
        conn.close()
    return row_to_dict(row)


def insert_category(name, icon, color):
    conn = get_connection()
    try:
        cursor = conn.execute(
            "INSERT INTO categories (name, icon, color, is_default) VALUES (?, ?, ?, 0)",
            (name, icon, color),
        )
        conn.commit()
        return cursor.lastrowid
    finally:
        conn.close()


def delete_category_row(category_id):
    """
    Delete a custom category. Its expenses are moved to 'Others' so that
    no data is lost. Returns (deleted?, message).
    """
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM categories WHERE id = ?", (category_id,)).fetchone()
        if row is None:
            return False, "Category not found."
        if row["is_default"]:
            return False, "Default categories cannot be deleted."
        conn.execute(
            "UPDATE expenses SET category = 'Others' WHERE category = ? COLLATE NOCASE",
            (row["name"],),
        )
        conn.execute("DELETE FROM categories WHERE id = ?", (category_id,))
        conn.commit()
        return True, "Category '%s' deleted. Its expenses were moved to Others." % row["name"]
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Budgets
# ---------------------------------------------------------------------------
def fetch_budget_for_month(month):
    """
    Return the budget for a month as a dict {month, amount, carried_from}.
    If the month has no budget, the latest earlier budget is carried forward.
    Returns None if no budget has ever been set.
    """
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM budgets WHERE month = ?", (month,)).fetchone()
        if row:
            return {"month": month, "amount": row["amount"], "carried_from": None}
        row = conn.execute(
            "SELECT * FROM budgets WHERE month < ? ORDER BY month DESC LIMIT 1", (month,)
        ).fetchone()
        if row:
            return {"month": month, "amount": row["amount"], "carried_from": row["month"]}
        return None
    finally:
        conn.close()


def save_budget_row(month, amount):
    conn = get_connection()
    try:
        conn.execute(
            "INSERT INTO budgets (month, amount) VALUES (?, ?) "
            "ON CONFLICT(month) DO UPDATE SET amount = excluded.amount",
            (month, amount),
        )
        conn.commit()
    finally:
        conn.close()


def fetch_all_budgets():
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM budgets ORDER BY month DESC").fetchall()
    finally:
        conn.close()
    return [row_to_dict(r) for r in rows]


# ---------------------------------------------------------------------------
# Reset
# ---------------------------------------------------------------------------
def clear_all_data():
    """Delete all expenses, budgets and custom categories."""
    conn = get_connection()
    try:
        conn.execute("DELETE FROM expenses")
        conn.execute("DELETE FROM budgets")
        conn.execute("DELETE FROM categories WHERE is_default = 0")
        conn.execute("DELETE FROM sqlite_sequence WHERE name = 'expenses'")
        conn.commit()
    finally:
        conn.close()
