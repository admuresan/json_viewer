# See architectural_instructions before making changes
"""
File API Routes for JSON Viewer.
Handles file operations: check-file-exists, read-file, write-file, render-json.
"""

import json
import logging
from flask import Blueprint, jsonify, request

from services.file_service import FileService

bp = Blueprint('file_api', __name__)
logger = logging.getLogger(__name__)


@bp.route('/render-json', methods=['POST'])
def render_json():
    """
    API endpoint to receive JSON data and return rendered HTML.
    Used by report_dashboard to get rendered JSON tree HTML.
    """
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No JSON data provided'}), 400
        
        json_content = data.get('json')
        title = data.get('title', 'JSON Data')
        
        if json_content is None:
            return jsonify({'error': 'Missing "json" field'}), 400
        
        # Validate and parse JSON
        result = FileService.validate_json_string(json_content)
        if 'error' in result:
            return jsonify({'error': result['error']}), result.get('status', 400)
        
        return jsonify({
            'success': True,
            'data': result['data'],
            'title': title
        })
    except Exception as e:
        logger.error(f"Error in render_json: {e}")
        return jsonify({'error': str(e)}), 500


@bp.route('/check-file-exists', methods=['POST'])
def check_file_exists():
    """Check if a file exists at the given path."""
    data = request.get_json()
    file_path = data.get('filePath')
    
    if not file_path:
        return jsonify({'error': 'No file path provided'}), 400
    
    try:
        exists = FileService.check_exists(file_path)
        return jsonify({'exists': exists})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@bp.route('/read-file', methods=['POST'])
def read_file():
    """Read the content of a file."""
    data = request.get_json()
    file_path = data.get('filePath')
    
    result = FileService.read_file(file_path)
    
    if 'error' in result:
        return jsonify({'error': result['error']}), result.get('status', 500)
    
    return jsonify(result)


@bp.route('/write-file', methods=['POST'])
def write_file():
    """Write content to a file."""
    data = request.get_json()
    file_path = data.get('filePath')
    content = data.get('content')
    
    result = FileService.write_file(file_path, content)
    
    if 'error' in result:
        return jsonify({'error': result['error']}), result.get('status', 500)
    
    return jsonify(result)
