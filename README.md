# JSON Viewer Toolkit

A standalone JSON viewer application for rendering and exploring JSON data with a tree-view interface.

## Features

- **Tree View Rendering**: Expandable/collapsible JSON tree with syntax highlighting
- **Large File Support**: Lazy loading and chunked rendering for large JSON files
- **Multiple Input Methods**:
    - Paste JSON directly
    - Open local JSON files (drag & drop supported)
    - Load from AWS S3
- **Context Menu**: Right-click to copy values, keys, or JSON paths
- **Cross-Origin Support**: CORS enabled for integration with other tools like report_dashboard

## Running the Application

### Setup Virtual Environment

First, create and activate a virtual environment:

**Windows:**
```bash
cd json_viewer
python -m venv venv
venv\Scripts\activate.bat
```

**Linux/Mac:**
```bash
cd json_viewer
python3 -m venv venv
source venv/bin/activate
```

**Or use the setup script:**
```bash
# Windows
setup_venv.bat

# Linux/Mac
chmod +x setup_venv.sh
./setup_venv.sh

# Or Python script (cross-platform)
python setup_venv.py
```

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Run the Application

```bash
python app.py
```

The application runs on **port 6004** by default.

## API Endpoints

### `GET /`

Main page - Custom JSON viewer with input panel

### `GET /view`

JSON viewer for specific inquiry/test suite data (receives testId and versionPath via URL params)

### `POST /api/render-json`

Receive JSON data and return rendered structure. Used by report_dashboard integration.

**Request Body:**

```json
{
	"json": { "your": "json data" },
	"title": "Optional title"
}
```

### `POST /api/read-file`

Read a local file and return its contents.

### `GET /api/aws-accounts`

Get list of configured AWS accounts for S3 access.

### `POST /api/s3/list-files`

List JSON files in an S3 bucket folder.

### `POST /api/s3/download`

Download and return contents of a file from S3.

## AWS S3 Configuration

To use S3 functionality:

1. Copy `credentials/credentials_template.json` to `credentials/credentials.json`
2. Add your AWS access keys and configure regions

## Integration with Report Dashboard

The report_dashboard can open JSON data in this viewer by passing data via URL parameters:

- `jsonData`: URL-encoded JSON string
- `title`: Optional title for the viewer

Or by opening `/view` with:

- `testId`: The test ID
- `versionPath`: Path to the version folder
- `reportDashboardUrl`: URL of the report_dashboard for fetching test suite data
