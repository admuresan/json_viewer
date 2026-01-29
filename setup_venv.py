#!/usr/bin/env python3
"""
Setup script to create virtual environment for JSON Viewer
Run this script to create and set up the virtual environment.
"""

import os
import sys
import subprocess
import venv
from pathlib import Path

def main():
    script_dir = Path(__file__).parent
    venv_dir = script_dir / 'venv'
    requirements_file = script_dir / 'requirements.txt'
    
    print("Creating virtual environment...")
    
    # Create virtual environment
    try:
        venv.create(venv_dir, with_pip=True)
        print(f"✓ Virtual environment created at {venv_dir}")
    except Exception as e:
        print(f"✗ Failed to create virtual environment: {e}")
        return 1
    
    # Determine the Python executable in the venv
    if sys.platform == 'win32':
        python_exe = venv_dir / 'Scripts' / 'python.exe'
        pip_exe = venv_dir / 'Scripts' / 'pip.exe'
    else:
        python_exe = venv_dir / 'bin' / 'python'
        pip_exe = venv_dir / 'bin' / 'pip'
    
    print("\nUpgrading pip...")
    try:
        subprocess.run([str(pip_exe), 'install', '--upgrade', 'pip'], check=True)
        print("✓ pip upgraded")
    except subprocess.CalledProcessError as e:
        print(f"⚠ Warning: Failed to upgrade pip: {e}")
    
    print("\nInstalling requirements...")
    if not requirements_file.exists():
        print(f"⚠ Warning: {requirements_file} not found")
        return 0
    
    try:
        subprocess.run([str(pip_exe), 'install', '-r', str(requirements_file)], check=True)
        print("✓ Requirements installed")
    except subprocess.CalledProcessError as e:
        print(f"✗ Failed to install requirements: {e}")
        return 1
    
    print("\n" + "="*50)
    print("Virtual environment created successfully!")
    print("="*50)
    print("\nTo activate the virtual environment:")
    if sys.platform == 'win32':
        print("  venv\\Scripts\\activate.bat")
    else:
        print("  source venv/bin/activate")
    print("\nTo run the application:")
    print("  python app.py")
    print()
    
    return 0

if __name__ == '__main__':
    sys.exit(main())
