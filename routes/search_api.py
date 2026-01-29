# See architectural_instructions before making changes
"""
Search API Routes for JSON Viewer.
Handles search and path navigation: search, get-keys.
"""

import logging
from flask import Blueprint, jsonify, request

from services.search_service import SearchService

bp = Blueprint('search_api', __name__)
logger = logging.getLogger(__name__)


@bp.route('/search', methods=['POST'])
def search_json():
    """
    Search for a string value within a JSON structure at a specified path.
    Returns matching paths with context around the found string.
    """
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        json_data = data.get('json')
        path_segments = data.get('path', [])
        search_value = data.get('value', '')
        
        result = SearchService.search(json_data, path_segments, search_value)
        
        if 'error' in result:
            return jsonify({'error': result['error']}), result.get('status', 500)
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"Error in search_json: {e}")
        return jsonify({'error': str(e)}), 500


@bp.route('/get-keys', methods=['POST'])
def get_keys():
    """
    Get the keys or indices available at a specified path in the JSON.
    Used for populating path selector dropdowns.
    """
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        json_data = data.get('json')
        path_segments = data.get('path', [])
        
        result = SearchService.get_keys(json_data, path_segments)
        
        if 'error' in result:
            return jsonify({'error': result['error']}), result.get('status', 500)
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f"Error in get_keys: {e}")
        return jsonify({'error': str(e)}), 500
