#!/bin/bash
# Setup script to create virtual environment for JSON Viewer

echo "Creating virtual environment..."
python3 -m venv venv || python -m venv venv

if [ $? -ne 0 ]; then
    echo "Failed to create virtual environment. Please ensure Python is installed."
    exit 1
fi

echo "Activating virtual environment..."
source venv/bin/activate || . venv/bin/activate

echo "Upgrading pip..."
pip install --upgrade pip

echo "Installing requirements..."
pip install -r requirements.txt

echo ""
echo "Virtual environment created successfully!"
echo ""
echo "To activate the virtual environment, run:"
echo "  source venv/bin/activate"
echo ""
echo "To run the application:"
echo "  python app.py"
echo ""
