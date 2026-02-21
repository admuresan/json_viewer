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


def get_feature_requestor_url():
    """Get Feature Requestor URL from environment variable or construct from defaults."""
    feature_requestor_url = os.environ.get('FEATURE_REQUESTOR_URL')
    if not feature_requestor_url:
        # Try to construct from server domain or IP
        server_domain = os.environ.get('SERVER_DOMAIN', 'blackgrid.ddns.net')
        server_ip = os.environ.get('SERVER_IP', '40.233.70.245')
        feature_requestor_port = int(os.environ.get('FEATURE_REQUESTOR_PORT', '6003'))
        # Prefer domain over IP
        if server_domain and server_domain != 'localhost':
            feature_requestor_url = f'http://{server_domain}:{feature_requestor_port}'
        else:
            feature_requestor_url = f'http://{server_ip}:{feature_requestor_port}'
    return feature_requestor_url


@bp.route('/favicon.svg')
def favicon():
    """Serve logo from app root: logo.svg preferred, fallback to favicon.svg."""
    for name in ('logo.svg', 'favicon.svg'):
        path = os.path.join(BASE_DIR, name)
        if os.path.isfile(path):
            return send_from_directory(BASE_DIR, name, mimetype='image/svg+xml')
    from flask import abort
    abort(404)


@bp.route('/')
def index():
    """Main JSON viewer page - custom JSON input."""
    return render_template('json_viewer_custom.html', feature_requestor_url=get_feature_requestor_url())


@bp.route('/view')
def json_viewer():
    """JSON viewer page for viewing raw inquiry and test suite data."""
    return render_template('json_viewer.html', feature_requestor_url=get_feature_requestor_url())
