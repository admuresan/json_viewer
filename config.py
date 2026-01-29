# See architectural_instructions before making changes
"""
Configuration module for JSON Viewer Flask application.
Centralizes configuration values and credentials management.
"""

import os
import logging

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Directory paths
BASE_DIR = os.path.dirname(__file__)
CREDENTIALS_DIR = os.path.join(BASE_DIR, 'credentials')
CREDENTIALS_FILE = os.path.join(CREDENTIALS_DIR, 'credentials.json')

# Flask configuration
FLASK_CONFIG = {
    'DEBUG': True,
    'PORT': 5006,
}
