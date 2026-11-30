"""
Automated tests for the Smart Expense Tracker (Section 6.5 Testing Plan).

Run from the project folder:
    python3 -m unittest discover tests -v

The tests use a temporary database, so your real data is never touched.
"""

import os
import sys
import tempfile
import unittest
from datetime import date, timedelta

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import database as db  # noqa: E402

TEMP_DIR = tempfile.mkdtemp()
db.DB_PATH = os.path.join(TEMP_DIR, "test.db")

import tracker  # noqa: E402
from app import app  # noqa: E402

TODAY = date.today().isoformat()
MONTH = TODAY[:7]


def valid_expense(**changes):
    data = {"amount": 120, "category": "Food", "date": TODAY,
            "description": "Lunch at canteen", "payment_method": "UPI"}
    data.update(changes)
    return data


class BaseTest(unittest.TestCase):
    def setUp(self):
        if os.path.exists(db.DB_PATH):
            os.remove(db.DB_PATH)
        tracker.load_data()
        self.client = app.test_client()

    def add(self, **changes):
        return self.client.post("/api/expenses", json=valid_expense(**changes))


class TestValidation(BaseTest):
    def test_valid_expense_is_saved(self):
        res = self.add()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.get_json()["expense"]["amount"], 120)
        self.assertEqual(db.count_expenses(), 1)

    def test_negative_and_zero_amounts_rejected(self):
        for amount in [-50, 0, "0", "-1", "abc", "", None, "nan", "inf"]:
            res = self.add(amount=amount)
            self.assertEqual(res.status_code, 400, "amount=%r should fail" % amount)
            self.assertIn("amount", res.get_json()["errors"])
        self.assertEqual(db.count_expenses(), 0)

    def test_invalid_dates_rejected(self):
        future = (date.today() + timedelta(days=1)).isoformat()
        for bad in ["2026-02-30", "2026-13-01", "27/11/2026", "hello", "", future, "1990-01-01"]:
            res = self.add(date=bad)
            self.assertEqual(res.status_code, 400, "date=%r should fail" % bad)
            self.assertIn("date", res.get_json()["errors"])

    def test_empty_description_rejected(self):
        for bad in ["", "   ", None]:
            res = self.add(description=bad)
            self.assertEqual(res.status_code, 400)
            self.assertIn("description", res.get_json()["errors"])

    def test_unknown_category_and_payment_rejected(self):
        self.assertEqual(self.add(category="Spaceships").status_code, 400)
        self.assertEqual(self.add(payment_method="Bitcoin").status_code, 400)

    def test_missing_body_handled(self):
        res = self.client.post("/api/expenses", data="not json")
        self.assertEqual(res.status_code, 400)


class TestCrud(BaseTest):
    def test_edit_and_delete(self):
        expense_id = self.add().get_json()["expense"]["id"]
        res = self.client.put("/api/expenses/%d" % expense_id,
                              json=valid_expense(amount=250, description="Pizza night", category="Food"))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(db.fetch_expense(expense_id)["amount"], 250)
        self.assertEqual(db.fetch_expense(expense_id)["description"], "Pizza night")

        bad = self.client.put("/api/expenses/%d" % expense_id, json=valid_expense(amount=-5))
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(db.fetch_expense(expense_id)["amount"], 250)  # unchanged

        self.assertEqual(self.client.delete("/api/expenses/%d" % expense_id).status_code, 200)
        self.assertIsNone(db.fetch_expense(expense_id))
        self.assertEqual(self.client.delete("/api/expenses/%d" % expense_id).status_code, 404)
        self.assertEqual(self.client.put("/api/expenses/999", json=valid_expense()).status_code, 404)

    def test_search_filter_sort(self):
        self.add(amount=50, description="Coffee", category="Food")
        self.add(amount=300, description="Metro card", category="Travel", payment_method="Card")
        self.add(amount=150, description="Notebook", category="Education", payment_method="Cash")
        data = self.client.get("/api/expenses?search=metro").get_json()
        self.assertEqual(data["count"], 1)
        data = self.client.get("/api/expenses?category=Food").get_json()
        self.assertEqual(data["count"], 1)
        data = self.client.get("/api/expenses?payment=Cash").get_json()
        self.assertEqual(data["expenses"][0]["description"], "Notebook")
        data = self.client.get("/api/expenses?sort=amount_desc").get_json()
        self.assertEqual([e["amount"] for e in data["expenses"]], [300, 150, 50])
        data = self.client.get("/api/expenses?month=%s" % MONTH).get_json()
        self.assertEqual(data["total"], 500)

    def test_data_persists_after_restart(self):
        self.add()
        # Simulate closing and re-opening the app
        tracker.load_data()
        self.assertEqual(db.count_expenses(), 1)

    def test_database_created_automatically(self):
        os.remove(db.DB_PATH)
        self.assertFalse(os.path.exists(db.DB_PATH))
        tracker.load_data()
        self.assertTrue(os.path.exists(db.DB_PATH))
        self.assertEqual(len(db.fetch_categories()), 8)


class TestCategories(BaseTest):
    def test_suggest_category(self):
        cases = {"Pizza with friends": "Food", "restaurant bill": "Food", "Coffee": "Food",
                 "Bus ticket": "Travel", "metro recharge": "Travel", "auto to college": "Travel",
                 "petrol": "Travel", "Books for sem 1": "Education", "stationery": "Education",
                 "Udemy course": "Education", "Netflix": "Entertainment", "movie night": "Entertainment",
                 "gaming top-up": "Entertainment"}
        for text, expected in cases.items():
            self.assertEqual(tracker.suggest_category(text)["category"], expected, text)
        self.assertIsNone(tracker.suggest_category("xyz qwerty")["category"])

    def test_custom_category(self):
        res = self.client.post("/api/categories", json={"name": "Hostel"})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(self.client.post("/api/categories", json={"name": "hostel"}).status_code, 400)
        self.assertEqual(self.client.post("/api/categories", json={"name": ""}).status_code, 400)
        self.assertEqual(self.add(category="Hostel", description="Hostel mess fee").status_code, 201)
        cat_id = res.get_json()["category"]["id"]
        self.assertEqual(self.client.delete("/api/categories/%d" % cat_id).status_code, 200)
        self.assertEqual(db.fetch_expenses()[0]["category"], "Others")
        food = db.fetch_category_by_name("Food")
        self.assertEqual(self.client.delete("/api/categories/%d" % food["id"]).status_code, 400)


class TestBudget(BaseTest):
    def test_budget_levels(self):
        self.client.post("/api/budget", json={"month": MONTH, "amount": 1000})
        self.add(amount=500)
        self.assertEqual(tracker.check_budget(MONTH)["status"], "safe")
        res = self.add(amount=310)  # 81%
        self.assertEqual(res.get_json()["budget"]["status"], "warning")
        b = tracker.check_budget(MONTH)
        self.assertEqual(b["percent"], 81.0)
        self.assertEqual(b["remaining"], 190)
        res = self.add(amount=200)  # 101%
        self.assertEqual(res.get_json()["budget"]["status"], "exceeded")
        self.assertEqual(tracker.check_budget(MONTH)["remaining"], -10)

    def test_budget_validation(self):
        for bad in [0, -100, "abc", ""]:
            self.assertEqual(self.client.post("/api/budget", json={"month": MONTH, "amount": bad}).status_code, 400)
        self.assertEqual(self.client.post("/api/budget", json={"month": "2026-15", "amount": 500}).status_code, 400)

    def test_budget_carried_forward(self):
        previous = tracker.shift_month(MONTH, -1)
        self.client.post("/api/budget", json={"month": previous, "amount": 9000})
        b = tracker.check_budget(MONTH)
        self.assertEqual(b["budget"], 9000)
        self.assertEqual(b["carried_from"], previous)


class TestReportsAndPages(BaseTest):
    def test_report_numbers(self):
        self.client.post("/api/budget", json={"month": MONTH, "amount": 2000})
        self.add(amount=700, category="Food")
        self.add(amount=300, category="Travel", description="Bus")
        r = tracker.generate_report(MONTH)
        self.assertEqual(r["total"], 1000)
        self.assertEqual(r["highest_category"]["category"], "Food")
        self.assertEqual(r["highest_category"]["percent"], 70.0)
        self.assertEqual(r["budget"]["percent"], 50.0)
        texts = " ".join(i["text"] for i in r["insights"])
        self.assertIn("You have spent 35% of your monthly budget on food.", texts)
        self.assertEqual(sum(r["daily"]["values"]), 1000)

    def test_all_pages_and_endpoints_load(self):
        self.client.post("/api/demo-data", json={})
        for url in ["/", "/add", "/expenses", "/budget", "/reports", "/calendar", "/settings",
                    "/report/print", "/api/dashboard", "/api/trend?period=daily", "/api/trend?period=weekly",
                    "/api/trend?period=monthly", "/api/report", "/api/calendar", "/api/notifications",
                    "/api/budget", "/api/categories", "/api/suggest?description=pizza"]:
            res = self.client.get(url)
            self.assertEqual(res.status_code, 200, url)
        self.assertEqual(self.client.get("/nope").status_code, 404)
        self.assertEqual(self.client.get("/api/nope").status_code, 404)

    def test_csv_exports(self):
        self.add(amount=99.5, description="Chai, samosa")
        res = self.client.get("/export/csv")
        self.assertEqual(res.status_code, 200)
        self.assertIn("text/csv", res.content_type)
        text = res.get_data(as_text=True)
        self.assertIn('"Chai, samosa"', text)
        self.assertIn("99.50", text)
        res = self.client.get("/export/report?month=%s" % MONTH)
        self.assertIn("CATEGORY-WISE SPENDING", res.get_data(as_text=True))

    def test_demo_and_reset(self):
        self.assertEqual(self.client.post("/api/demo-data", json={}).status_code, 200)
        self.assertGreater(db.count_expenses(), 50)
        self.assertEqual(self.client.post("/api/demo-data", json={}).status_code, 400)
        self.assertEqual(self.client.post("/api/reset", json={}).status_code, 400)
        self.assertEqual(self.client.post("/api/reset", json={"confirm": "DELETE"}).status_code, 200)
        self.assertEqual(db.count_expenses(), 0)

    def test_inr_format(self):
        self.assertEqual(tracker.format_inr(123456.5), "₹1,23,456.50")
        self.assertEqual(tracker.format_inr(1000), "₹1,000")
        self.assertEqual(tracker.format_inr(1000, True), "₹1,000.00")
        self.assertEqual(tracker.format_inr(10000000), "₹1,00,00,000")


if __name__ == "__main__":
    unittest.main()
