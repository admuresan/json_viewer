# See architectural_instructions before making changes
"""
Page Routes for JSON Viewer.
Handles page rendering routes (/, /view, /favicon).
"""

import os
from flask import Blueprint, render_template, send_from_directory

bp = Blueprint('pages', __name__)

# Get the base directory for serving static files
BASE_DIR = os.path.dirname(os.path.dirname(__file__))


@bp.route('/favicon.svg')
def favicon():
    """Serve the favicon."""
    return send_from_directory(BASE_DIR, 'favicon.svg', mimetype='image/svg+xml')


@bp.route('/')
def index():
    """Main JSON viewer page - custom JSON input."""
    return render_template('json_viewer_custom.html')


@bp.route('/view')
def json_viewer():
    """JSON viewer page for viewing raw inquiry and test suite data."""
    return render_template('json_viewer.html')
