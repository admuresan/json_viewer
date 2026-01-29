// See architectural_instructions before making changes
/**
 * Utility Functions for JSON Viewer
 * Common helper functions used across modules.
 */

/**
 * Escape HTML for safe display.
 * @param {string} text - Text to escape.
 * @returns {string} Escaped HTML.
 */
function escapeHtml(text) {
	const div = document.createElement("div");
	div.textContent = text;
	return div.innerHTML;
}

/**
 * Show loading state in the JSON output area.
 * @param {string} message - Loading message.
 * @param {string} progress - Optional progress text.
 */
function showLoading(message = "Parsing JSON...", progress = "") {
	const jsonOutput = document.getElementById("json-output");
	if (!jsonOutput) return;

	jsonOutput.innerHTML = `
        <div class="loading-state">
            <div class="loading-spinner"></div>
            <p>${message}</p>
            ${progress ? `<p class="progress-text">${progress}</p>` : ""}
        </div>
    `;
}

/**
 * Show empty state in the JSON output area.
 */
function showEmptyState() {
	const jsonOutput = document.getElementById("json-output");
	const headerInfo = document.getElementById("header-info");
	const sizeWarning = document.getElementById("size-warning");

	if (jsonOutput) {
		jsonOutput.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">{ }</div>
                <h4>No JSON loaded</h4>
                <p>Paste JSON text or open a file to view it here</p>
            </div>
        `;
	}

	if (headerInfo) headerInfo.textContent = "";
	if (sizeWarning) sizeWarning.style.display = "none";
}

/**
 * Show error state in the JSON output area.
 * @param {string} title - Error title.
 * @param {string} message - Error message.
 */
function showError(title, message) {
	const jsonOutput = document.getElementById("json-output");
	if (!jsonOutput) return;

	jsonOutput.innerHTML = `
        <div class="json-viewer-error">
            <div class="json-viewer-error-title">${escapeHtml(title)}</div>
            <pre>${escapeHtml(message)}</pre>
        </div>
    `;
}

/**
 * Parse JSON in a way that won't block UI for too long.
 * @param {string} jsonString - JSON string to parse.
 * @returns {Promise<object>} Parsed JSON data.
 */
function parseJsonSafe(jsonString) {
	return new Promise((resolve, reject) => {
		setTimeout(() => {
			try {
				const data = JSON.parse(jsonString);
				resolve(data);
			} catch (error) {
				reject(error);
			}
		}, 50);
	});
}

/**
 * Parse a JSONPath string into segments.
 * @param {string} pathString - Path like "$.foo.bar[0].baz".
 * @returns {string[]} Array of path segments.
 */
function parsePathString(pathString) {
	const segments = [];
	// Remove leading $
	let path = pathString.startsWith("$") ? pathString.substring(1) : pathString;

	// Match segments like .key or [index]
	const regex = /\.([^.\[\]]+)|\[(\d+)\]/g;
	let match;

	while ((match = regex.exec(path)) !== null) {
		if (match[1] !== undefined) {
			segments.push(match[1]);
		} else if (match[2] !== undefined) {
			segments.push(match[2]);
		}
	}

	return segments;
}

/**
 * Convert path segments to JSONPath string.
 * @param {string[]} segments - Array of path segments.
 * @returns {string} JSONPath string.
 */
function pathSegmentsToString(segments) {
	let path = "$";
	for (const segment of segments) {
		if (/^\d+$/.test(segment)) {
			path += `[${segment}]`;
		} else {
			path += `.${segment}`;
		}
	}
	return path;
}

/**
 * Get value at a given path in the JSON.
 * @param {object} data - JSON data.
 * @param {string[]} pathSegments - Path segments.
 * @returns {*} Value at path or undefined.
 */
function getValueAtPath(data, pathSegments) {
	let current = data;
	for (const segment of pathSegments) {
		if (current === null || typeof current !== "object") {
			return undefined;
		}
		if (Array.isArray(current)) {
			const idx = parseInt(segment, 10);
			if (isNaN(idx) || idx < 0 || idx >= current.length) {
				return undefined;
			}
			current = current[idx];
		} else {
			if (!(segment in current)) {
				return undefined;
			}
			current = current[segment];
		}
	}
	return current;
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.escapeHtml = escapeHtml;
	window.showLoading = showLoading;
	window.showEmptyState = showEmptyState;
	window.showError = showError;
	window.parseJsonSafe = parseJsonSafe;
	window.parsePathString = parsePathString;
	window.pathSegmentsToString = pathSegmentsToString;
	window.getValueAtPath = getValueAtPath;
}
