#!/bin/bash

# Deployment script for JSON Viewer
# Deploys to Oracle Ubuntu 22.04 server with SSL/HTTPS support

set -e  # Exit on error

# Get the directory where this script is located
# This works whether script is called directly or from another script
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

# Change to script directory to ensure we're in the right place
# This handles both scenarios: direct execution and execution from root deploy script
cd "$SCRIPT_DIR"

# Read deployment config (relative to script directory)
DEPLOY_CONFIG="ssh/deploy_config.json"
DEPLOY_CONFIG_PATH="$SCRIPT_DIR/$DEPLOY_CONFIG"

# Verify config file exists
if [ ! -f "$DEPLOY_CONFIG" ] && [ ! -f "$DEPLOY_CONFIG_PATH" ]; then
    echo "❌ Error: $DEPLOY_CONFIG not found"
    echo "   Looked in: $(pwd)"
    echo "   Also tried: $DEPLOY_CONFIG_PATH"
    exit 1
fi

# Try to find Python (try py for Windows, then python, then python3)
if command -v py &> /dev/null; then
    PYTHON_CMD="py"
elif command -v python &> /dev/null; then
    PYTHON_CMD="python"
elif command -v python3 &> /dev/null; then
    PYTHON_CMD="python3"
else
    echo "❌ Error: Python not found. Please install Python or add it to PATH."
    exit 1
fi

# Load configuration from deploy_config.json using Python
# Use Python's os.path.join to handle path correctly on both Windows and Unix
# Since we cd'd to SCRIPT_DIR, we can use relative paths, but also try absolute as fallback
SERVER_IP=$($PYTHON_CMD -c "
import json, os
script_dir = r'$SCRIPT_DIR'
config_file = 'ssh/deploy_config.json'
# Try relative path first (since we cd'd to script_dir), then absolute
for path in [config_file, os.path.join(script_dir, config_file)]:
    try:
        if os.path.exists(path):
            with open(path, 'r') as f:
                config = json.load(f)
                print(config.get('prod_server_ip', '40.233.70.245'))
                exit(0)
    except Exception:
        continue
print('40.233.70.245')
" 2>/dev/null)

APP_PORT=$($PYTHON_CMD -c "
import json, os
script_dir = r'$SCRIPT_DIR'
config_file = 'ssh/deploy_config.json'
# Try relative path first (since we cd'd to script_dir), then absolute
for path in [config_file, os.path.join(script_dir, config_file)]:
    try:
        if os.path.exists(path):
            with open(path, 'r') as f:
                config = json.load(f)
                print(config.get('server_port', 6004))
                exit(0)
    except Exception:
        continue
print('6004')
" 2>/dev/null)

SERVER_DOMAIN=$($PYTHON_CMD -c "
import json, os
script_dir = r'$SCRIPT_DIR'
config_file = 'ssh/deploy_config.json'
# Try relative path first (since we cd'd to script_dir), then absolute
for path in [config_file, os.path.join(script_dir, config_file)]:
    try:
        if os.path.exists(path):
            with open(path, 'r') as f:
                config = json.load(f)
                print(config.get('server_domain', 'blackgrid.ddns.net'))
                exit(0)
    except Exception:
        continue
print('blackgrid.ddns.net')
" 2>/dev/null || echo "blackgrid.ddns.net")

# Verify values were read correctly
if [ -z "$APP_PORT" ] || [ "$APP_PORT" = "None" ] || ! [[ "$APP_PORT" =~ ^[0-9]+$ ]]; then
    echo "❌ Error: Failed to read server_port from config file. Got: '$APP_PORT'"
    echo "   Config file: $DEPLOY_CONFIG_PATH"
    echo "   Current directory: $(pwd)"
    echo "   Script directory: $SCRIPT_DIR"
    echo "   Please check that the file exists and contains a valid 'server_port' field."
    exit 1
fi

# Configuration defaults
SERVER_USER="ubuntu"
SSH_KEY="ssh/ssh-key-2025-12-26.key"
APP_NAME="json_viewer"
APP_DIR="/opt/$APP_NAME"  # Install to /opt for system-wide applications
VENV_NAME="${APP_NAME}_venv"  # Specific name for virtual environment
SERVICE_NAME="${APP_NAME}.service"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}Deploying JSON Viewer${NC}"
echo -e "${GREEN}========================================${NC}"
echo "Configuration loaded from: $DEPLOY_CONFIG"
echo "Server: $SERVER_USER@$SERVER_IP"
echo "App Directory: $APP_DIR"
echo "Port: $APP_PORT (from config file: server_port)"
echo "Domain: $SERVER_DOMAIN (from config file: server_domain or default)"
echo -e "${GREEN}========================================${NC}"
echo ""

# Check if SSH key exists
if [ ! -f "$SSH_KEY" ]; then
    echo -e "${RED}❌ Error: SSH key not found at $SSH_KEY${NC}"
    exit 1
fi

# Set proper permissions for SSH key
chmod 600 "$SSH_KEY"

# Build SSH command
SSH_CMD="ssh -i $SSH_KEY -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null"

echo -e "${YELLOW}📦 Preparing deployment package...${NC}"

# Check if rsync is available, otherwise use tar+scp
if command -v rsync &> /dev/null; then
    echo "Using rsync for file transfer..."
    # Create a temporary directory for deployment
    TEMP_DIR=$(mktemp -d 2>/dev/null || echo "/tmp/deploy_$$")
    DEPLOY_DIR="$TEMP_DIR/$APP_NAME"
    
    # Copy application files (exclude unnecessary files)
    mkdir -p "$DEPLOY_DIR"
    rsync -av --progress \
        --exclude='.git' \
        --exclude='__pycache__' \
        --exclude='*.pyc' \
        --exclude='venv' \
        --exclude='*_venv' \
        --exclude='node_modules' \
        --exclude='.gitignore' \
        --exclude='*.bat' \
        --exclude='find_python.bat' \
        --exclude='ssh' \
        --exclude='instructions' \
        --exclude='.DS_Store' \
        ./ "$DEPLOY_DIR/"
    
    echo ""
    echo -e "${YELLOW}🚀 Uploading files to server...${NC}"
    
    # Prepare server and stop service
    $SSH_CMD "$SERVER_USER@$SERVER_IP" << REMOTE_EOF
        set -e
        APP_DIR="$APP_DIR"
        APP_PORT="$APP_PORT"
        SERVICE_NAME="$SERVICE_NAME"
        
        # Create app directory with proper permissions
        sudo mkdir -p "\$APP_DIR"
        sudo chown -R ubuntu:ubuntu "\$APP_DIR"
        
        # Stop existing service if it's running
        if sudo systemctl is-active --quiet "\$SERVICE_NAME" 2>/dev/null; then
            echo "🛑 Stopping existing \$SERVICE_NAME service..."
            sudo systemctl stop "\$SERVICE_NAME" || true
            sleep 2
        fi
        
        # Check if port is still in use by another service
        if netstat -tuln 2>/dev/null | grep -q ":\$APP_PORT " || ss -tuln 2>/dev/null | grep -q ":\$APP_PORT "; then
            echo "⚠️  Warning: Port \$APP_PORT is still in use by another service!"
            echo "Please stop the service using port \$APP_PORT or choose a different port."
            exit 1
        fi
REMOTE_EOF
    
    # Copy files to server
    rsync -avz --progress -e "$SSH_CMD" \
        "$DEPLOY_DIR/" "$SERVER_USER@$SERVER_IP:$APP_DIR/"
    
    # Clean up temp directory
    rm -rf "$TEMP_DIR"
else
    echo "rsync not found, using tar+scp for file transfer..."
    echo -e "${YELLOW}🚀 Uploading files to server...${NC}"
    
    # Prepare server and stop service
    $SSH_CMD "$SERVER_USER@$SERVER_IP" << REMOTE_EOF
        set -e
        APP_DIR="$APP_DIR"
        APP_PORT="$APP_PORT"
        SERVICE_NAME="$SERVICE_NAME"
        
        # Create app directory with proper permissions
        sudo mkdir -p "\$APP_DIR"
        sudo chown -R ubuntu:ubuntu "\$APP_DIR"
        
        # Stop existing service if it's running
        if sudo systemctl is-active --quiet "\$SERVICE_NAME" 2>/dev/null; then
            echo "🛑 Stopping existing \$SERVICE_NAME service..."
            sudo systemctl stop "\$SERVICE_NAME" || true
        fi
        
        # Check if port is still in use by another service
        if netstat -tuln 2>/dev/null | grep -q ":\$APP_PORT " || ss -tuln 2>/dev/null | grep -q ":\$APP_PORT "; then
            sleep 2
            if netstat -tuln 2>/dev/null | grep -q ":\$APP_PORT " || ss -tuln 2>/dev/null | grep -q ":\$APP_PORT "; then
                echo "⚠️  Warning: Port \$APP_PORT is still in use by another service!"
                echo "Please stop the service using port \$APP_PORT or choose a different port."
                exit 1
            fi
        fi
REMOTE_EOF
    
    # Create tar archive and upload
    tar --exclude='.git' \
        --exclude='__pycache__' \
        --exclude='*.pyc' \
        --exclude='venv' \
        --exclude='*_venv' \
        --exclude='node_modules' \
        --exclude='.gitignore' \
        --exclude='*.bat' \
        --exclude='find_python.bat' \
        --exclude='ssh' \
        --exclude='instructions' \
        --exclude='.DS_Store' \
        --exclude='deploy.sh' \
        -czf - . | $SSH_CMD "$SERVER_USER@$SERVER_IP" "sudo mkdir -p $APP_DIR && sudo chown -R ubuntu:ubuntu $APP_DIR && cd $APP_DIR && tar -xzf -"
fi

echo ""
echo -e "${YELLOW}🔧 Setting up application on server...${NC}"

# Run setup commands on server
$SSH_CMD "$SERVER_USER@$SERVER_IP" << REMOTE_EOF
    set -e
    APP_DIR="$APP_DIR"
    APP_PORT="$APP_PORT"
    VENV_NAME="$VENV_NAME"
    SERVICE_NAME="$SERVICE_NAME"
    SERVER_DOMAIN="$SERVER_DOMAIN"
    SERVER_IP="$SERVER_IP"
    
    # Ensure directory exists and has proper ownership
    sudo mkdir -p "\$APP_DIR"
    sudo chown -R ubuntu:ubuntu "\$APP_DIR"
    
    cd "\$APP_DIR"
    
    echo "📦 Installing system dependencies..."
    sudo apt-get update -qq
    sudo apt-get install -y python3 python3-pip python3-venv nginx certbot python3-certbot-nginx > /dev/null 2>&1 || true
    
    VENV_DIR="\$APP_DIR/\$VENV_NAME"
    VENV_REQUIREMENTS="\$VENV_DIR/requirements.txt"
    
    # Check if virtual environment exists and if requirements have changed
    RECREATE_VENV=false
    
    if [ ! -d "\$VENV_DIR" ]; then
        echo "🐍 Virtual environment not found. Creating new virtual environment..."
        RECREATE_VENV=true
    else
        echo "🔍 Checking if requirements have changed..."
        if [ ! -f "\$VENV_REQUIREMENTS" ]; then
            echo "⚠️  Requirements file not found in venv. Recreating virtual environment..."
            RECREATE_VENV=true
        elif ! cmp -s "\$APP_DIR/requirements.txt" "\$VENV_REQUIREMENTS" > /dev/null 2>&1; then
            echo "📝 Requirements file has changed. Recreating virtual environment..."
            RECREATE_VENV=true
        else
            echo "✅ Virtual environment exists and requirements are unchanged."
            echo "📥 Upgrading pip and checking for dependency updates..."
            "\$VENV_DIR/bin/pip" install --upgrade pip --quiet
            "\$VENV_DIR/bin/pip" install -r "\$APP_DIR/requirements.txt" --quiet --upgrade
        fi
    fi
    
    if [ "\$RECREATE_VENV" = true ]; then
        # Remove old venv if it exists
        if [ -d "\$VENV_DIR" ]; then
            echo "🗑️  Removing old virtual environment..."
            rm -rf "\$VENV_DIR"
        fi
        
        echo "🐍 Creating new virtual environment: \$VENV_NAME..."
        python3 -m venv "\$VENV_DIR"
        
        echo "📥 Installing Python dependencies..."
        "\$VENV_DIR/bin/pip" install --upgrade pip --quiet
        "\$VENV_DIR/bin/pip" install -r "\$APP_DIR/requirements.txt" --quiet
        
        echo "📋 Copying requirements.txt into virtual environment for future comparison..."
        cp "\$APP_DIR/requirements.txt" "\$VENV_REQUIREMENTS"
        echo "✅ Virtual environment created and requirements file saved."
    fi
    
    echo "📝 Using production app runner from repository..."
    
    echo "⚙️  Creating systemd service..."
    
    sudo tee /etc/systemd/system/\$SERVICE_NAME > /dev/null << SERVICEEOF
[Unit]
Description=JSON Viewer Application
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=\$APP_DIR
Environment="PATH=\$APP_DIR/\$VENV_NAME/bin"
Environment="PORT=\$APP_PORT"
Environment="SERVER_DOMAIN=\$SERVER_DOMAIN"
Environment="SERVER_IP=\$SERVER_IP"
ExecStart=\$APP_DIR/\$VENV_NAME/bin/python \$APP_DIR/run_production.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
SERVICEEOF
    
    echo "🔄 Reloading systemd and starting service..."
    sudo systemctl daemon-reload
    sudo systemctl enable \$SERVICE_NAME
    sudo systemctl restart \$SERVICE_NAME
    
    echo ""
    echo "✅ Checking service status..."
    sleep 2
    sudo systemctl status \$SERVICE_NAME --no-pager -l || true
    
    echo ""
    echo "🌐 Checking if app is responding..."
    sleep 3
    if curl -s -o /dev/null -w "%{http_code}" http://localhost:\$APP_PORT | grep -q "200\|404"; then
        echo "✅ Application is running on port \$APP_PORT"
    else
        echo "⚠️  Application may not be responding yet. Check logs with:"
        echo "   sudo journalctl -u \$SERVICE_NAME -f"
    fi
REMOTE_EOF

echo ""
echo -e "${YELLOW}🔐 Setting up SSL/HTTPS with nginx...${NC}"

# Set up SSL and nginx
$SSH_CMD "$SERVER_USER@$SERVER_IP" << REMOTE_EOF
    set -e
    APP_NAME="$APP_NAME"
    APP_PORT="$APP_PORT"
    SERVER_DOMAIN="$SERVER_DOMAIN"
    SERVER_IP="$SERVER_IP"
    SERVICE_NAME="$SERVICE_NAME"
    
    # Determine SSL certificate to use
    USE_LETSENCRYPT=false
    SSL_CERT=""
    SSL_KEY=""
    
    # Check for Let's Encrypt certificate (preferred)
    if sudo [ -f "/etc/letsencrypt/live/\${SERVER_DOMAIN}/fullchain.pem" ] && sudo [ -f "/etc/letsencrypt/live/\${SERVER_DOMAIN}/privkey.pem" ]; then
        SSL_CERT="/etc/letsencrypt/live/\${SERVER_DOMAIN}/fullchain.pem"
        SSL_KEY="/etc/letsencrypt/live/\${SERVER_DOMAIN}/privkey.pem"
        USE_LETSENCRYPT=true
        echo "✓ Found Let's Encrypt certificate for \${SERVER_DOMAIN}"
    elif sudo [ -f "/etc/letsencrypt/live/\${SERVER_IP}/fullchain.pem" ] && sudo [ -f "/etc/letsencrypt/live/\${SERVER_IP}/privkey.pem" ]; then
        SSL_CERT="/etc/letsencrypt/live/\${SERVER_IP}/fullchain.pem"
        SSL_KEY="/etc/letsencrypt/live/\${SERVER_IP}/privkey.pem"
        USE_LETSENCRYPT=true
        echo "✓ Found Let's Encrypt certificate for \${SERVER_IP}"
    else
        # Check for existing self-signed certificate
        if sudo [ -f "/etc/ssl/certs/\${APP_NAME}-selfsigned.crt" ] && sudo [ -f "/etc/ssl/private/\${APP_NAME}-selfsigned.key" ]; then
            SSL_CERT="/etc/ssl/certs/\${APP_NAME}-selfsigned.crt"
            SSL_KEY="/etc/ssl/private/\${APP_NAME}-selfsigned.key"
            echo "✓ Found existing self-signed certificate"
        else
            # Create self-signed certificate
            echo "📜 Creating self-signed SSL certificate..."
            sudo openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
                -keyout /etc/ssl/private/\${APP_NAME}-selfsigned.key \
                -out /etc/ssl/certs/\${APP_NAME}-selfsigned.crt \
                -subj "/C=US/ST=State/L=City/O=Organization/CN=\${SERVER_DOMAIN}" 2>/dev/null
            SSL_CERT="/etc/ssl/certs/\${APP_NAME}-selfsigned.crt"
            SSL_KEY="/etc/ssl/private/\${APP_NAME}-selfsigned.key"
            echo "✓ Created self-signed certificate"
        fi
    fi
    
    # Try to obtain Let's Encrypt certificate if not already available
    if [ "\$USE_LETSENCRYPT" != "true" ] && command -v certbot > /dev/null 2>&1; then
        echo ""
        echo "🔐 Attempting to obtain Let's Encrypt certificate..."
        
        # Stop nginx temporarily for standalone mode
        nginx_was_running=false
        if sudo systemctl is-active --quiet nginx 2>/dev/null; then
            nginx_was_running=true
            sudo systemctl stop nginx 2>/dev/null || true
        fi
        
        # Try to get certificate using standalone mode
        CERTBOT_OUTPUT=\$(sudo certbot certonly --standalone -d \${SERVER_DOMAIN} --non-interactive --agree-tos --register-unsafely-without-email 2>&1)
        CERTBOT_EXIT_CODE=\$?
        
        # Check if certificate exists after certbot run
        if sudo [ -f "/etc/letsencrypt/live/\${SERVER_DOMAIN}/fullchain.pem" ] && sudo [ -f "/etc/letsencrypt/live/\${SERVER_DOMAIN}/privkey.pem" ]; then
            SSL_CERT="/etc/letsencrypt/live/\${SERVER_DOMAIN}/fullchain.pem"
            SSL_KEY="/etc/letsencrypt/live/\${SERVER_DOMAIN}/privkey.pem"
            USE_LETSENCRYPT=true
            if echo "\$CERTBOT_OUTPUT" | grep -q "Successfully received certificate"; then
                echo "✓ Successfully obtained new Let's Encrypt certificate for \${SERVER_DOMAIN}"
            elif echo "\$CERTBOT_OUTPUT" | grep -q "not yet due for renewal"; then
                echo "✓ Let's Encrypt certificate already exists (not due for renewal)"
            else
                echo "✓ Using existing Let's Encrypt certificate for \${SERVER_DOMAIN}"
            fi
        elif [ \$CERTBOT_EXIT_CODE -eq 0 ] && echo "\$CERTBOT_OUTPUT" | grep -q "not yet due for renewal"; then
            SSL_CERT="/etc/letsencrypt/live/\${SERVER_DOMAIN}/fullchain.pem"
            SSL_KEY="/etc/letsencrypt/live/\${SERVER_DOMAIN}/privkey.pem"
            USE_LETSENCRYPT=true
            echo "✓ Let's Encrypt certificate exists (certbot confirmed)"
        else
            echo "⚠️  Could not obtain Let's Encrypt certificate (will use self-signed)"
            echo "   This is normal if:"
            echo "   - Domain \${SERVER_DOMAIN} does not resolve to this server's IP"
            echo "   - Port 80 is not accessible from the internet"
            echo "   - Rate limited by Let's Encrypt"
        fi
        
        # Restart nginx if it was running
        if [ "\$nginx_was_running" = "true" ]; then
            sudo systemctl start nginx 2>/dev/null || true
        fi
    fi
    
    # Verify SSL certificate and key are set
    if [ -z "\$SSL_CERT" ] || [ -z "\$SSL_KEY" ]; then
        echo "ERROR: SSL certificate or key not set!"
        exit 1
    fi
    
    # Verify certificate files actually exist
    if ! sudo [ -f "\$SSL_CERT" ] || ! sudo [ -f "\$SSL_KEY" ]; then
        echo "ERROR: SSL certificate files not found!"
        echo "Expected certificate: \$SSL_CERT"
        echo "Expected key: \$SSL_KEY"
        exit 1
    fi
    
    echo "SSL Certificate: \$SSL_CERT"
    echo "SSL Key: \$SSL_KEY"
    
    # Calculate HTTPS port (app port + 10000 for nginx proxy)
    HTTPS_PORT=\$((APP_PORT + 10000))
    
    # Create nginx config file
    sudo tee /tmp/\${APP_NAME}_nginx.conf > /dev/null << 'NGINXCONF'
# HTTP server - redirect to HTTPS
server {
    listen 80;
    server_name DOMAIN_PLACEHOLDER SERVER_IP_PLACEHOLDER;
    
    # Allow Let's Encrypt ACME challenge
    location /.well-known/acme-challenge/ {
        root /var/www/html;
        allow all;
    }
    
    # Redirect all other HTTP to HTTPS
    location / {
        return 301 https://\$host\$request_uri;
    }
}

# HTTPS server - proxy to JSON Viewer
server {
    listen HTTPS_PORT_PLACEHOLDER ssl http2;
    server_name DOMAIN_PLACEHOLDER SERVER_IP_PLACEHOLDER;

    # SSL certificates
    ssl_certificate CERT_PLACEHOLDER;
    ssl_certificate_key KEY_PLACEHOLDER;

    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;
NGINXCONF
    
    # Add OCSP stapling if using Let's Encrypt
    if [ "\$USE_LETSENCRYPT" = "true" ]; then
        if sudo [ -d "/etc/letsencrypt/live/\${SERVER_DOMAIN}" ]; then
            LE_CHAIN="/etc/letsencrypt/live/\${SERVER_DOMAIN}/chain.pem"
        elif sudo [ -d "/etc/letsencrypt/live/\${SERVER_IP}" ]; then
            LE_CHAIN="/etc/letsencrypt/live/\${SERVER_IP}/chain.pem"
        else
            LE_CHAIN=""
        fi
        
        if [ -n "\$LE_CHAIN" ] && sudo [ -f "\$LE_CHAIN" ]; then
            sudo tee -a /tmp/\${APP_NAME}_nginx.conf > /dev/null << OCSPCONF
    # OCSP stapling (Let's Encrypt)
    ssl_stapling on;
    ssl_stapling_verify on;
    ssl_trusted_certificate \$LE_CHAIN;
OCSPCONF
        fi
    fi
    
    # Add security headers and proxy configuration
    sudo tee -a /tmp/\${APP_NAME}_nginx.conf > /dev/null << 'PROXYCONF'
    
    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Proxy to JSON Viewer app
    location / {
        proxy_pass http://127.0.0.1:APP_PORT_PLACEHOLDER;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header X-Forwarded-Port \$server_port;
        
        # WebSocket support
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
PROXYCONF
    
    # Replace placeholders
    sudo sed -i "s|DOMAIN_PLACEHOLDER|\${SERVER_DOMAIN}|g" /tmp/\${APP_NAME}_nginx.conf
    sudo sed -i "s|SERVER_IP_PLACEHOLDER|\${SERVER_IP}|g" /tmp/\${APP_NAME}_nginx.conf
    sudo sed -i "s|CERT_PLACEHOLDER|\${SSL_CERT}|g" /tmp/\${APP_NAME}_nginx.conf
    sudo sed -i "s|KEY_PLACEHOLDER|\${SSL_KEY}|g" /tmp/\${APP_NAME}_nginx.conf
    sudo sed -i "s|HTTPS_PORT_PLACEHOLDER|\${HTTPS_PORT}|g" /tmp/\${APP_NAME}_nginx.conf
    sudo sed -i "s|APP_PORT_PLACEHOLDER|\${APP_PORT}|g" /tmp/\${APP_NAME}_nginx.conf
    
    # Backup existing nginx config if it exists
    if [ -f /etc/nginx/sites-available/\${APP_NAME} ]; then
        sudo cp /etc/nginx/sites-available/\${APP_NAME} /etc/nginx/sites-available/\${APP_NAME}.backup.\$(date +%Y%m%d_%H%M%S)
    fi
    
    # Move config to final location
    sudo mv /tmp/\${APP_NAME}_nginx.conf /etc/nginx/sites-available/\${APP_NAME}
    
    # Enable the site
    sudo ln -sf /etc/nginx/sites-available/\${APP_NAME} /etc/nginx/sites-enabled/\${APP_NAME}
    
    # Test nginx configuration
    if sudo nginx -t; then
        sudo systemctl reload nginx
        echo "✓ Nginx configured and reloaded successfully"
        if [ "\$USE_LETSENCRYPT" = "true" ]; then
            echo "✓ Using Let's Encrypt certificates (auto-renewing)"
        else
            echo "⚠️  Using self-signed certificate (browsers will show security warning)"
            echo "   To upgrade to Let's Encrypt, ensure domain points to server and run:"
            echo "   sudo certbot certonly --standalone -d \${SERVER_DOMAIN} --non-interactive --agree-tos --register-unsafely-without-email"
        fi
    else
        echo "ERROR: Nginx configuration test failed"
        sudo nginx -t
        exit 1
    fi
    
    # Ensure firewall allows HTTP, HTTPS, and app port
    echo ""
    echo "🔓 Configuring firewall..."
    sudo ufw allow 80/tcp > /dev/null 2>&1 || true
    sudo ufw allow 443/tcp > /dev/null 2>&1 || true
    sudo ufw allow \$APP_PORT/tcp > /dev/null 2>&1 || true
    sudo ufw allow \$HTTPS_PORT/tcp > /dev/null 2>&1 || true
    echo "✓ Firewall configured for ports 80, 443, \$APP_PORT, and \$HTTPS_PORT"
    
    echo ""
    echo "🌐 Attempting to configure Oracle Cloud Security Lists..."
    
    # Check if OCI CLI is available
    if command -v oci > /dev/null 2>&1; then
        echo "   ✅ OCI CLI found"
        
        # Check if OCI config exists
        if [ -f ~/.oci/config ]; then
            echo "   ✅ OCI config found"
            
            # Try to find the security list for this instance
            INSTANCE_OCID=\$(curl -s http://169.254.169.254/opc/v2/instance/id 2>/dev/null || echo "")
            
            if [ -n "\$INSTANCE_OCID" ]; then
                echo "   ✅ Found instance OCID: \$INSTANCE_OCID"
                
                # Get VNIC and subnet information
                VNIC_OCID=\$(oci compute instance list-vnics --instance-id "\$INSTANCE_OCID" --query 'data[0].id' --raw-output 2>/dev/null || echo "")
                
                if [ -n "\$VNIC_OCID" ]; then
                    SUBNET_OCID=\$(oci network vnic get --vnic-id "\$VNIC_OCID" --query 'data.subnet-id' --raw-output 2>/dev/null || echo "")
                    
                    if [ -n "\$SUBNET_OCID" ]; then
                        SECURITY_LIST_OCID=\$(oci network subnet get --subnet-id "\$SUBNET_OCID" --query 'data."security-list-ids"[0]' --raw-output 2>/dev/null || echo "")
                        
                        if [ -n "\$SECURITY_LIST_OCID" ]; then
                            echo "   ✅ Found security list: \$SECURITY_LIST_OCID"
                            
                            # Add rules for HTTP, HTTPS, app port, and HTTPS port
                            for PORT in 80 443 \$APP_PORT \$HTTPS_PORT; do
                                # Check if rule already exists
                                EXISTING_RULE=\$(oci network security-list get --security-list-id "\$SECURITY_LIST_OCID" \
                                    --query "data.\"ingress-security-rules\"[?contains(description, 'JSON Viewer') && \"tcp-options\".\"destination-port-range\".min==\`\$PORT\` && \"tcp-options\".\"destination-port-range\".max==\`\$PORT\`]" \
                                    --raw-output 2>/dev/null || echo "")
                                
                                if [ -z "\$EXISTING_RULE" ] || [ "\$EXISTING_RULE" = "[]" ]; then
                                    echo "   📝 Adding ingress rule for port \$PORT..."
                                    
                                    # Create a temporary file with updated rules
                                    TEMP_RULES_FILE=\$(mktemp)
                                    export PORT
                                    
                                    # Get current security list and add new rule using Python
                                    oci network security-list get --security-list-id "\$SECURITY_LIST_OCID" \
                                        --query 'data."ingress-security-rules"' --raw-output 2>/dev/null | \
                                        python3 -c "
import sys, json, os
port = int(os.environ.get('PORT', 80))
try:
    rules = json.load(sys.stdin)
    if not isinstance(rules, list):
        rules = []
    # Add new rule
    new_rule = {
        'protocol': '6',
        'source': '0.0.0.0/0',
        'isStateless': False,
        'description': f'JSON Viewer - Port {port}',
        'tcpOptions': {
            'destinationPortRange': {'min': port, 'max': port}
        }
    }
    rules.append(new_rule)
    print(json.dumps(rules))
except Exception as e:
    # If parsing fails, create minimal rule set
    print(json.dumps([{
        'protocol': '6',
        'source': '0.0.0.0/0',
        'isStateless': False,
        'description': f'JSON Viewer - Port {port}',
        'tcpOptions': {
            'destinationPortRange': {'min': port, 'max': port}
        }
    }]))
" > "\$TEMP_RULES_FILE" 2>/dev/null
                                    
                                    # Update security list
                                    if [ -s "\$TEMP_RULES_FILE" ] && \
                                       oci network security-list update --security-list-id "\$SECURITY_LIST_OCID" \
                                       --ingress-security-rules file://"\$TEMP_RULES_FILE" > /dev/null 2>&1; then
                                        echo "   ✅ Successfully added Oracle Cloud Security List rule for port \$PORT!"
                                        rm -f "\$TEMP_RULES_FILE"
                                    else
                                        echo "   ⚠️  Failed to update security list automatically for port \$PORT"
                                        rm -f "\$TEMP_RULES_FILE"
                                    fi
                                else
                                    echo "   ✅ Security list rule for port \$PORT already exists"
                                fi
                            done
                        else
                            echo "   ⚠️  Could not find security list OCID"
                        fi
                    else
                        echo "   ⚠️  Could not find subnet OCID"
                    fi
                else
                    echo "   ⚠️  Could not find VNIC OCID"
                fi
            else
                echo "   ⚠️  Could not get instance OCID from metadata service"
            fi
        else
            echo "   ⚠️  OCI config not found at ~/.oci/config"
            echo "   To enable automatic security list configuration:"
            echo "   1. Install OCI CLI: https://docs.oracle.com/en-us/iaas/Content/API/SDKDocs/cliinstall.htm"
            echo "   2. Configure: oci setup config"
        fi
    else
        echo "   ⚠️  OCI CLI not installed"
        echo "   To enable automatic security list configuration, install OCI CLI:"
        echo "   bash -c \"\$(curl -L https://raw.githubusercontent.com/oracle/oci-cli/master/scripts/install/install.sh)\""
    fi
    
    echo ""
    echo "✅ Firewall configuration complete!"
REMOTE_EOF

echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}✅ Deployment Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Application Details:"
echo "  - Direct HTTP: http://$SERVER_IP:$APP_PORT"
HTTPS_PORT=$((APP_PORT + 10000))
echo "  - HTTPS (via nginx): https://$SERVER_IP:$HTTPS_PORT"
echo "  - HTTPS (via domain): https://$SERVER_DOMAIN:$HTTPS_PORT"
echo "  - Service: $SERVICE_NAME"
echo "  - Port: $APP_PORT (direct access)"
echo "  - HTTPS Port: $HTTPS_PORT (nginx proxy)"
echo ""
echo "Useful Commands:"
echo "  - View logs: ssh $SERVER_USER@$SERVER_IP 'sudo journalctl -u $SERVICE_NAME -f'"
echo "  - Restart: ssh $SERVER_USER@$SERVER_IP 'sudo systemctl restart $SERVICE_NAME'"
echo "  - Stop: ssh $SERVER_USER@$SERVER_IP 'sudo systemctl stop $SERVICE_NAME'"
echo "  - Status: ssh $SERVER_USER@$SERVER_IP 'sudo systemctl status $SERVICE_NAME'"
echo "  - Nginx status: ssh $SERVER_USER@$SERVER_IP 'sudo systemctl status nginx'"
echo ""
echo -e "${YELLOW}⚠️  IMPORTANT: Make sure ports are accessible from the web!${NC}"
echo ""
echo "   The deploy script attempted to configure Oracle Cloud Security Lists automatically."
echo "   If OCI CLI is installed and configured on the server, the rules were added automatically."
echo ""
echo "   If you need to configure manually:"
echo "   1. Go to Networking → Virtual Cloud Networks"
echo "   2. Select your VCN → Security Lists"
echo "   3. Add Ingress Rules for:"
echo "      - Port 80 (HTTP)"
echo "      - Port 443 (HTTPS)"
echo "      - Port $APP_PORT (Direct app access)"
echo "      - Port $HTTPS_PORT (HTTPS via nginx)"
echo "      - Source: 0.0.0.0/0"
echo "      - Protocol: TCP"
echo "      - Description: JSON Viewer"
echo ""
echo "   To enable automatic configuration in future deployments:"
echo "   - Install OCI CLI on the server: https://docs.oracle.com/en-us/iaas/Content/API/SDKDocs/cliinstall.htm"
echo "   - Configure OCI CLI: oci setup config"
echo ""
