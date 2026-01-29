# See architectural_instructions before making changes
"""
Search Service for JSON Viewer.
Handles JSON search and path navigation logic.
"""

import json
import logging

logger = logging.getLogger(__name__)


class SearchService:
    """Service class for JSON search operations."""

    @staticmethod
    def navigate_to_path(json_data, path_segments: list) -> tuple:
        """
        Navigate to a specified path in the JSON data.
        
        Args:
            json_data: The JSON data to navigate.
            path_segments: List of path segments to follow.
            
        Returns:
            Tuple of (current_value, current_path_string, error_dict).
            If error, current_value is None.
        """
        current = json_data
        current_path = '$'
        
        for segment in path_segments:
            if segment == '' or segment == '--':
                continue
            
            if isinstance(current, list):
                try:
                    idx = int(segment)
                    if 0 <= idx < len(current):
                        current = current[idx]
                        current_path = f'{current_path}[{idx}]'
                    else:
                        return None, None, {'error': f'Index {idx} out of range', 'status': 400}
                except ValueError:
                    return None, None, {'error': f'Invalid array index: {segment}', 'status': 400}
            elif isinstance(current, dict):
                if segment in current:
                    current = current[segment]
                    current_path = f'{current_path}.{segment}'
                else:
                    return None, None, {'error': f'Key "{segment}" not found', 'status': 400}
            else:
                return None, None, {'error': f'Cannot navigate into non-container at path {current_path}', 'status': 400}
        
        return current, current_path, None

    @staticmethod
    def search(json_data, path_segments: list, search_value: str) -> dict:
        """
        Search for a string value within a JSON structure at a specified path.
        
        Args:
            json_data: The JSON data to search.
            path_segments: List of path segments to navigate to before searching.
            search_value: The value to search for.
            
        Returns:
            Dictionary with search results or error.
        """
        if json_data is None:
            return {'error': 'Missing "json" field', 'status': 400}
        
        if not search_value:
            return {'error': 'Missing "value" field', 'status': 400}
        
        # Parse JSON if it's a string
        if isinstance(json_data, str):
            try:
                json_data = json.loads(json_data)
            except json.JSONDecodeError as e:
                return {'error': f'Invalid JSON: {str(e)}', 'status': 400}
        
        # Navigate to the specified path
        current, current_path, error = SearchService.navigate_to_path(json_data, path_segments)
        if error:
            return error
        
        # Search for the value in the current scope
        results = []
        search_lower = search_value.lower()
        
        def search_recursive(obj, path, depth=0):
            """Recursively search for the value in the object."""
            if depth > 100:  # Prevent infinite recursion
                return
            
            if isinstance(obj, str):
                if search_lower in obj.lower():
                    # Find position of match for context
                    pos = obj.lower().find(search_lower)
                    start = max(0, pos - 30)
                    end = min(len(obj), pos + len(search_value) + 30)
                    context = obj[start:end]
                    if start > 0:
                        context = '...' + context
                    if end < len(obj):
                        context = context + '...'
                    
                    results.append({
                        'path': path,
                        'context': context,
                        'matchStart': pos - start + (3 if start > 0 else 0),
                        'matchLength': len(search_value),
                        'isString': True
                    })
            elif isinstance(obj, (int, float, bool)) or obj is None:
                str_val = str(obj).lower()
                if search_lower in str_val:
                    results.append({
                        'path': path,
                        'context': str(obj),
                        'matchStart': str_val.find(search_lower),
                        'matchLength': len(search_value),
                        'isString': False
                    })
            elif isinstance(obj, list):
                for i, item in enumerate(obj):
                    item_path = f'{path}[{i}]'
                    search_recursive(item, item_path, depth + 1)
            elif isinstance(obj, dict):
                for key, value in obj.items():
                    # Also search in keys
                    if search_lower in key.lower():
                        results.append({
                            'path': f'{path}.{key}',
                            'context': f'Key: {key}',
                            'matchStart': key.lower().find(search_lower) + 5,  # +5 for "Key: "
                            'matchLength': len(search_value),
                            'isString': False,
                            'isKey': True
                        })
                    
                    item_path = f'{path}.{key}'
                    search_recursive(value, item_path, depth + 1)
        
        search_recursive(current, current_path)
        
        # Limit results to prevent huge responses
        max_results = 100
        truncated = len(results) > max_results
        
        return {
            'success': True,
            'results': results[:max_results],
            'totalCount': len(results),
            'truncated': truncated,
            'searchPath': current_path,
            'searchValue': search_value
        }

    @staticmethod
    def get_keys(json_data, path_segments: list) -> dict:
        """
        Get the keys or indices available at a specified path in the JSON.
        
        Args:
            json_data: The JSON data.
            path_segments: List of path segments to navigate to.
            
        Returns:
            Dictionary with 'keys' and 'type', or 'error' on failure.
        """
        if json_data is None:
            return {'error': 'Missing "json" field', 'status': 400}
        
        # Parse JSON if it's a string
        if isinstance(json_data, str):
            try:
                json_data = json.loads(json_data)
            except json.JSONDecodeError as e:
                return {'error': f'Invalid JSON: {str(e)}', 'status': 400}
        
        # Navigate to the specified path
        current = json_data
        
        for segment in path_segments:
            if segment == '' or segment == '--':
                continue
            
            if isinstance(current, list):
                try:
                    idx = int(segment)
                    if 0 <= idx < len(current):
                        current = current[idx]
                    else:
                        return {'keys': [], 'type': 'invalid'}
                except ValueError:
                    return {'keys': [], 'type': 'invalid'}
            elif isinstance(current, dict):
                if segment in current:
                    current = current[segment]
                else:
                    return {'keys': [], 'type': 'invalid'}
            else:
                return {'keys': [], 'type': 'primitive'}
        
        # Get available keys/indices at current location
        if isinstance(current, dict):
            keys = list(current.keys())
            return {
                'success': True,
                'keys': keys,
                'type': 'object',
                'count': len(keys)
            }
        elif isinstance(current, list):
            return {
                'success': True,
                'keys': list(range(len(current))),
                'type': 'array',
                'count': len(current)
            }
        else:
            return {
                'success': True,
                'keys': [],
                'type': 'primitive'
            }
