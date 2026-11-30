#!/bin/bash
# One-click start for macOS / Linux:  ./run.sh
cd "$(dirname "$0")"
if [ ! -d "venv" ]; then
  echo "First run: creating virtual environment..."
  python3 -m venv venv || { echo "Python 3 is not installed. See README.md"; exit 1; }
  ./venv/bin/pip install -r requirements.txt
fi
./venv/bin/python app.py
