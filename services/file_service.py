# See architectural_instructions before making changes
"""
File Service for JSON Viewer.
Handles file read/write operations with validation and backup creation.
"""

import os
import json
import shutil
import logging

logger = logging.getLogger(__name__)


class FileService:
    """Service class for file operations."""

    @staticmethod
    def check_exists(file_path: str) -> bool:
        """
        Check if a file exists at the given path.
        
        Args:
            file_path: Path to the file to check.
            
        Returns:
            True if file exists, False otherwise.
        """
        return os.path.exists(file_path)

    @staticmethod
    def read_file(file_path: str) -> dict:
        """
        Read the content of a file.
        
        Args:
            file_path: Path to the file to read.
            
        Returns:
            Dictionary with 'success' and 'content' keys, or 'error' on failure.
        """
        if not file_path:
            return {'error': 'No file path provided', 'status': 400}
        
        if not os.path.exists(file_path):
            return {'error': 'File not found', 'status': 404}
        
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                content = f.read()
            return {'success': True, 'content': content}
        except Exception as e:
            return {'error': str(e), 'status': 500}

    @staticmethod
    def write_file(file_path: str, content: str) -> dict:
        """
        Write content to a file with validation and backup.
        
        Args:
            file_path: Path to the file to write.
            content: Content to write (must be valid JSON).
            
        Returns:
            Dictionary with 'success' and 'message' keys, or 'error' on failure.
        """
        if not file_path:
            return {'error': 'No file path provided', 'status': 400}
        
        if content is None:
            return {'error': 'No content provided', 'status': 400}
        
        # Security check: only allow writing to files that exist
        if not os.path.exists(file_path):
            return {'error': 'File does not exist. Cannot create new files.', 'status': 404}
        
        # Validate that content is valid JSON before writing
        try:
            json.loads(content)
        except json.JSONDecodeError as e:
            return {'error': f'Invalid JSON: {str(e)}', 'status': 400}
        
        try:
            # Create backup before writing
            backup_path = file_path + '.bak'
            try:
                shutil.copy2(file_path, backup_path)
            except Exception as backup_error:
                logger.warning(f"Could not create backup: {backup_error}")
            
            # Write the content
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(content)
            
            return {
                'success': True,
                'message': 'File saved successfully',
                'bytesWritten': len(content.encode('utf-8'))
            }
        except PermissionError:
            return {'error': 'Permission denied. Cannot write to file.', 'status': 403}
        except Exception as e:
            logger.error(f"Failed to write file: {e}")
            return {'error': str(e), 'status': 500}

    @staticmethod
    def validate_json_string(json_string: str) -> dict:
        """
        Validate and parse a JSON string.
        
        Args:
            json_string: String to validate as JSON.
            
        Returns:
            Dictionary with 'success' and 'data' keys, or 'error' on failure.
        """
        if not json_string:
            return {'error': 'No JSON data provided', 'status': 400}
        
        if isinstance(json_string, str):
            try:
                data = json.loads(json_string)
                return {'success': True, 'data': data}
            except json.JSONDecodeError as e:
                return {'error': f'Invalid JSON: {str(e)}', 'status': 400}
        
        # Already parsed
        return {'success': True, 'data': json_string}
