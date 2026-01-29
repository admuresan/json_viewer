# See architectural_instructions before making changes
"""
S3 Service for JSON Viewer.
Handles AWS S3 operations including credentials loading and file operations.
"""

import os
import json
import tempfile
import logging
import boto3
from botocore.exceptions import ClientError, NoCredentialsError

from config import CREDENTIALS_FILE

logger = logging.getLogger(__name__)


class S3Service:
    """Service class for AWS S3 operations."""

    @staticmethod
    def load_credentials() -> dict | None:
        """
        Load AWS credentials from the credentials file.
        
        Returns:
            Dictionary with credentials or None if not found.
        """
        if not os.path.exists(CREDENTIALS_FILE):
            return None
        try:
            with open(CREDENTIALS_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception as e:
            logger.error(f"Failed to load AWS credentials: {e}")
            return None

    @staticmethod
    def get_accounts() -> dict:
        """
        Get list of configured AWS accounts.
        
        Returns:
            Dictionary with 'accounts' list and optional 'message'.
        """
        credentials = S3Service.load_credentials()
        if not credentials:
            return {
                'accounts': [],
                'message': 'No credentials file found. Copy credentials_template.json to credentials.json and configure your accounts.'
            }
        
        accounts = credentials.get('accounts', {})
        account_list = [
            {'name': name, 'region': info.get('region', 'us-east-1')}
            for name, info in accounts.items()
        ]
        
        return {'accounts': account_list}

    @staticmethod
    def _get_s3_client(account_name: str) -> tuple:
        """
        Get S3 client for the specified account.
        
        Args:
            account_name: Name of the AWS account.
            
        Returns:
            Tuple of (s3_client, error_dict). If error, s3_client is None.
        """
        credentials = S3Service.load_credentials()
        if not credentials:
            return None, {'error': 'No credentials file found', 'status': 400}
        
        accounts = credentials.get('accounts', {})
        account_info = accounts.get(account_name)
        
        if not account_info:
            return None, {'error': f'Account "{account_name}" not found in credentials', 'status': 400}
        
        s3_client = boto3.client(
            's3',
            aws_access_key_id=account_info.get('access_key_id'),
            aws_secret_access_key=account_info.get('secret_access_key'),
            region_name=account_info.get('region', 'us-east-1')
        )
        
        return s3_client, None

    @staticmethod
    def list_files(account_name: str, bucket_name: str, folder: str) -> dict:
        """
        List JSON files in an S3 folder.
        
        Args:
            account_name: Name of the AWS account.
            bucket_name: Name of the S3 bucket.
            folder: Folder path within the bucket.
            
        Returns:
            Dictionary with 'success' and 'files' keys, or 'error' on failure.
        """
        if not account_name:
            return {'error': 'AWS account is required', 'status': 400}
        if not bucket_name:
            return {'error': 'Bucket name is required', 'status': 400}
        
        # Normalize folder path
        if folder and not folder.endswith('/'):
            folder = folder + '/'
        
        s3_client, error = S3Service._get_s3_client(account_name)
        if error:
            return error
        
        try:
            paginator = s3_client.get_paginator('list_objects_v2')
            json_files = []
            
            for page in paginator.paginate(Bucket=bucket_name, Prefix=folder):
                for obj in page.get('Contents', []):
                    key = obj['Key']
                    # Only include .json files (not folders)
                    if key.endswith('.json') and key != folder:
                        # Get just the filename
                        filename = key[len(folder):] if folder else key
                        # Skip files in subfolders
                        if '/' not in filename:
                            json_files.append({
                                'key': key,
                                'filename': filename,
                                'size': obj['Size'],
                                'lastModified': obj['LastModified'].isoformat()
                            })
            
            # Sort by filename
            json_files.sort(key=lambda x: x['filename'])
            
            return {
                'success': True,
                'files': json_files,
                'bucket': bucket_name,
                'folder': folder
            }
            
        except ClientError as e:
            return S3Service._handle_client_error(e, bucket_name, account_name)
        except NoCredentialsError:
            return {'error': 'Invalid or missing AWS credentials', 'status': 403}
        except Exception as e:
            logger.error(f"Failed to list S3 files: {e}")
            return {'error': str(e), 'status': 500}

    @staticmethod
    def download_file(account_name: str, bucket_name: str, key: str) -> dict:
        """
        Download a file from S3 and return its contents.
        
        Args:
            account_name: Name of the AWS account.
            bucket_name: Name of the S3 bucket.
            key: S3 object key.
            
        Returns:
            Dictionary with 'success' and 'content' keys, or 'error' on failure.
        """
        if not account_name:
            return {'error': 'AWS account is required', 'status': 400}
        if not bucket_name:
            return {'error': 'Bucket name is required', 'status': 400}
        if not key:
            return {'error': 'Key is required', 'status': 400}
        
        s3_client, error = S3Service._get_s3_client(account_name)
        if error:
            return error
        
        try:
            # Download to temporary file
            with tempfile.NamedTemporaryFile(mode='w+b', suffix='.json', delete=False) as tmp_file:
                tmp_path = tmp_file.name
            
            try:
                s3_client.download_file(bucket_name, key, tmp_path)
                
                # Read the content
                with open(tmp_path, 'r', encoding='utf-8') as f:
                    content = f.read()
                
                result = {
                    'success': True,
                    'content': content,
                    'bucket': bucket_name,
                    'key': key,
                    'size': len(content)
                }
                
                # Try to parse as JSON to validate
                try:
                    json.loads(content)
                except json.JSONDecodeError:
                    result['warning'] = 'Content is not valid JSON'
                
                return result
            finally:
                # Clean up temp file
                if os.path.exists(tmp_path):
                    os.unlink(tmp_path)
                    
        except ClientError as e:
            return S3Service._handle_client_error(e, bucket_name, account_name, key)
        except NoCredentialsError:
            return {'error': 'Invalid or missing AWS credentials', 'status': 403}
        except Exception as e:
            logger.error(f"Failed to download S3 file: {e}")
            return {'error': str(e), 'status': 500}

    @staticmethod
    def upload_file(account_name: str, bucket_name: str, key: str, content: str) -> dict:
        """
        Upload content to S3 as a JSON file.
        
        Args:
            account_name: Name of the AWS account.
            bucket_name: Name of the S3 bucket.
            key: S3 object key.
            content: JSON content to upload.
            
        Returns:
            Dictionary with 'success' key, or 'error' on failure.
        """
        if not account_name:
            return {'error': 'AWS account is required', 'status': 400}
        if not bucket_name:
            return {'error': 'Bucket name is required', 'status': 400}
        if not key:
            return {'error': 'Key is required', 'status': 400}
        if not content:
            return {'error': 'Content is required', 'status': 400}
        
        s3_client, error = S3Service._get_s3_client(account_name)
        if error:
            return error
        
        try:
            # Validate JSON before upload
            try:
                json.loads(content)
            except json.JSONDecodeError as e:
                return {'error': f'Invalid JSON content: {e}', 'status': 400}
            
            # Upload to S3
            s3_client.put_object(
                Bucket=bucket_name,
                Key=key,
                Body=content.encode('utf-8'),
                ContentType='application/json'
            )
            
            return {
                'success': True,
                'message': 'File uploaded successfully',
                'bucket': bucket_name,
                'key': key,
                'size': len(content)
            }
                
        except ClientError as e:
            return S3Service._handle_client_error(e, bucket_name, account_name, key)
        except NoCredentialsError:
            return {'error': 'Invalid or missing AWS credentials', 'status': 403}
        except Exception as e:
            logger.error(f"Failed to upload to S3: {e}")
            return {'error': str(e), 'status': 500}

    @staticmethod
    def _handle_client_error(e: ClientError, bucket_name: str, account_name: str, key: str = None) -> dict:
        """
        Handle AWS ClientError and return appropriate error response.
        
        Args:
            e: The ClientError exception.
            bucket_name: Name of the bucket.
            account_name: Name of the account.
            key: Optional S3 object key.
            
        Returns:
            Dictionary with 'error' and 'status' keys.
        """
        error_code = e.response.get('Error', {}).get('Code', 'Unknown')
        error_message = e.response.get('Error', {}).get('Message', str(e))
        
        if error_code == 'NoSuchBucket':
            return {'error': f'Bucket "{bucket_name}" does not exist', 'status': 404}
        elif error_code == 'NoSuchKey' and key:
            return {'error': f'Key "{key}" not found in bucket "{bucket_name}"', 'status': 404}
        elif error_code in ('AccessDenied', 'InvalidAccessKeyId', 'SignatureDoesNotMatch'):
            return {'error': f'Access denied. Check your AWS credentials for account "{account_name}"', 'status': 403}
        else:
            return {'error': f'S3 error ({error_code}): {error_message}', 'status': 500}
