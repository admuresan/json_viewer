@echo off
REM Setup script to create virtual environment for JSON Viewer

echo Creating virtual environment...
python -m venv venv

if %ERRORLEVEL% NEQ 0 (
    echo Failed to create virtual environment. Trying py launcher...
    py -m venv venv
)

if %ERRORLEVEL% NEQ 0 (
    echo Failed to create virtual environment. Please ensure Python is installed.
    pause
    exit /b 1
)

echo Activating virtual environment...
call venv\Scripts\activate.bat

echo Upgrading pip...
python -m pip install --upgrade pip

echo Installing requirements...
pip install -r requirements.txt

echo.
echo Virtual environment created successfully!
echo.
echo To activate the virtual environment, run:
echo   venv\Scripts\activate.bat
echo.
echo To run the application:
echo   python app.py
echo.
pause
