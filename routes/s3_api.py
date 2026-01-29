# See architectural_instructions before making changes
"""
S3 API Routes for JSON Viewer.
Handles AWS S3 operations: aws-accounts, list-files, download.
"""

import logging
from flask import Blueprint, jsonify, request

from services.s3_service import S3Service

bp = Blueprint('s3_api', __name__)
logger = logging.getLogger(__name__)


@bp.route('/aws-accounts')
def get_aws_accounts():
    """Get list of configured AWS accounts."""
    result = S3Service.get_accounts()
    return jsonify(result)


@bp.route('/list-files', methods=['POST'])
def list_s3_files():
    """List JSON files in an S3 folder."""
    data = request.get_json()
    
    account_name = data.get('account')
    bucket_name = data.get('bucket', '').strip()
    folder = data.get('folder', '').strip()
    
    result = S3Service.list_files(account_name, bucket_name, folder)
    
    if 'error' in result:
        return jsonify({'error': result['error']}), result.get('status', 500)
    
    return jsonify(result)


@bp.route('/download', methods=['POST'])
def download_s3_file():
    """Download a file from S3 and return its contents."""
    data = request.get_json()
    
    account_name = data.get('account')
    bucket_name = data.get('bucket', '').strip()
    key = data.get('key', '').strip()
    
    result = S3Service.download_file(account_name, bucket_name, key)
    
    if 'error' in result:
        return jsonify({'error': result['error']}), result.get('status', 500)
    
    return jsonify(result)


@bp.route('/upload', methods=['POST'])
def upload_s3_file():
    """Upload JSON content to S3."""
    data = request.get_json()
    
    account_name = data.get('account')
    bucket_name = data.get('bucket', '').strip()
    key = data.get('key', '').strip()
    content = data.get('content', '')
    
    result = S3Service.upload_file(account_name, bucket_name, key, content)
    
    if 'error' in result:
        return jsonify({'error': result['error']}), result.get('status', 500)
    
    return jsonify(result)
