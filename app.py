#!/usr/bin/env python3
# See architectural_instructions before making changes
"""
JSON Viewer Flask Application
A standalone JSON viewer for rendering and exploring JSON data.
Runs on port 6004.

This is the main entry point that registers all route blueprints.
"""

import os
import logging
from flask import Flask
from flask_cors import CORS

# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create Flask app
app = Flask(__name__, static_folder='static', static_url_path='/static')

from werkzeug.middleware.proxy_fix import ProxyFix
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_port=1, x_prefix=1)

app.config['SESSION_COOKIE_NAME'] = os.environ.get('SESSION_COOKIE_NAME', 'json_viewer_session')
app.config['SESSION_COOKIE_PATH'] = os.environ.get('APPLICATION_ROOT', '') or '/'

CORS(app)  # Enable CORS for cross-origin requests from report_dashboard

# Register blueprints
from routes.pages import bp as pages_bp
from routes.file_api import bp as file_api_bp
from routes.s3_api import bp as s3_api_bp
from routes.search_api import bp as search_api_bp

app.register_blueprint(pages_bp)
app.register_blueprint(file_api_bp, url_prefix='/api')
app.register_blueprint(s3_api_bp, url_prefix='/api/s3')
app.register_blueprint(search_api_bp, url_prefix='/api')


if __name__ == '__main__':
    debug = os.environ.get('FLASK_ENV') != 'production'
    host = '127.0.0.1' if debug else '0.0.0.0'
    app.run(debug=debug, host=host, port=6004)
