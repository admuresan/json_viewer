// See architectural_instructions before making changes
/**
 * Main Entry Point for JSON Viewer
 * Initializes all modules and wires them together.
 */

// Create global renderer instance
const renderer = new JsonTreeRenderer();
window.renderer = renderer;

/**
 * Parse and render JSON data
 * @param {string} jsonString - JSON string to parse
 * @param {number|null} actualFileSize - Actual file size in bytes
 * @param {object} meta - Metadata about the source
 */
async function parseAndRender(jsonString, actualFileSize = null, meta = {}) {
	const charCount = jsonString.length;
	const size = actualFileSize || charCount;
	const sizeStr = formatFileSize(size);
	const charStr = formatCharCount(charCount);

	const headerInfo = document.getElementById("header-info");
	const sizeWarning = document.getElementById("size-warning");
	const jsonOutput = document.getElementById("json-output");

	if (headerInfo) headerInfo.textContent = `(${sizeStr}, ${charStr})`;

	if (size >= JSON_TREE_CONFIG.LARGE_FILE_THRESHOLD) {
		if (sizeWarning) {
			sizeWarning.style.display = "block";
			sizeWarning.textContent = `Large file detected (${sizeStr}, ${charStr}). Rendering may take a moment.`;
		}
	} else {
		if (sizeWarning) sizeWarning.style.display = "none";
	}

	showLoading("Parsing JSON...", `${sizeStr}, ${charStr}`);

	try {
		const data = await parseJsonSafe(jsonString);
		JsonViewerState.parsedData = data;

		// Save to session storage for persistence across refresh
		saveToSessionStorage(jsonString, { fileSize: size, ...meta });

		showLoading("Rendering tree view...", "This may take a moment for large files");

		await new Promise((resolve) => requestAnimationFrame(resolve));

		const startTime = performance.now();
		if (jsonOutput) {
			jsonOutput.innerHTML = "";
			jsonOutput.appendChild(renderer.renderTree(data, "$"));
		}

		const renderTime = (performance.now() - startTime).toFixed(0);
		if (headerInfo) headerInfo.textContent = `(${sizeStr}, ${charStr}, rendered in ${renderTime}ms)`;

		// Update search bar if visible
		const searchBar = document.getElementById("search-bar");
		if (searchBar && searchBar.classList.contains("visible")) {
			rebuildPathSelector();
		}
	} catch (error) {
		showError("JSON Parse Error", error.message);
	}
}

/**
 * Clear all data and reset the viewer
 */
function clearAll() {
	const jsonInput = document.getElementById("json-input");
	const fileInput = document.getElementById("file-input");
	const fileNameEl = document.getElementById("file-name");
	const searchValueInput = document.getElementById("search-value-input");
	const searchResults = document.getElementById("search-results");

	if (jsonInput) {
		jsonInput.value = "";
		jsonInput.classList.remove("large-file-mode");
		jsonInput.disabled = false;
	}
	if (fileInput) fileInput.value = "";
	if (fileNameEl) fileNameEl.textContent = "";

	// Reset state
	JsonViewerState.reset();

	// Reset editor state
	if (typeof JsonEditorState !== "undefined" && JsonEditorState.reset) {
		JsonEditorState.reset();
	}

	// Clear session storage
	clearSessionStorage();

	// Reset search state
	if (searchValueInput) searchValueInput.value = "";
	if (searchResults) searchResults.classList.remove("visible");

	showEmptyState();
}

/**
 * Initialize panel resize functionality
 */
function initPanelResize() {
	const inputPanel = document.getElementById("input-panel");
	const collapseBtn = document.getElementById("collapse-btn");
	const expandBtn = document.getElementById("expand-btn");
	const hideBtn = document.getElementById("hide-btn");
	const resizeHandle = document.getElementById("resize-handle");

	if (collapseBtn && inputPanel) {
		collapseBtn.addEventListener("click", () => {
			inputPanel.style.width = ""; // Clear inline width
			inputPanel.classList.add("collapsed");
		});
	}

	if (expandBtn && inputPanel) {
		expandBtn.addEventListener("click", () => {
			inputPanel.style.width = ""; // Clear inline width
			inputPanel.classList.remove("collapsed");
		});
	}

	if (hideBtn && inputPanel) {
		hideBtn.addEventListener("click", () => {
			inputPanel.style.width = ""; // Clear inline width
			inputPanel.classList.add("collapsed");
		});
	}

	if (resizeHandle && inputPanel) {
		let isResizing = false;
		let startX = 0;
		let startWidth = 0;

		resizeHandle.addEventListener("mousedown", (e) => {
			isResizing = true;
			startX = e.clientX;
			startWidth = inputPanel.offsetWidth;
			document.body.style.cursor = "col-resize";
			document.body.style.userSelect = "none";
		});

		document.addEventListener("mousemove", (e) => {
			if (!isResizing) return;
			const diff = e.clientX - startX;
			const newWidth = Math.max(300, Math.min(600, startWidth + diff));
			inputPanel.style.width = newWidth + "px";
		});

		document.addEventListener("mouseup", () => {
			if (isResizing) {
				isResizing = false;
				document.body.style.cursor = "";
				document.body.style.userSelect = "";
			}
		});
	}
}

/**
 * Load JSON from a file path via the server API
 * @param {string} filePath - Path to the JSON file
 * @param {string|null} title - Optional title for the viewer
 */
async function loadFromFilePath(filePath, title = null) {
	showLoading("Loading file...", filePath);

	try {
		const response = await fetch((window.APP_BASE_PATH || '') + "/api/read-file", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ filePath }),
		});

		const data = await response.json();

		if (data.error) {
			showError("File Load Error", data.error);
			return;
		}

		if (data.success && data.content) {
			const jsonInput = document.getElementById("json-input");
			const fileNameEl = document.getElementById("file-name");
			const fileName = filePath.split("/").pop();

			// Store file path for reload functionality
			JsonViewerState.currentFilePath = filePath;

			if (fileNameEl) {
				fileNameEl.innerHTML = `${fileName} <span class="file-size">(${formatFileSize(data.content.length)}, ${formatCharCount(data.content.length)})</span>`;
			}

			if (title) {
				document.title = `JSON Viewer - ${title}`;
			} else {
				document.title = `JSON Viewer - ${fileName}`;
			}

			// Handle large files
			if (data.content.length >= JSON_TREE_CONFIG.HUGE_FILE_THRESHOLD) {
				JsonViewerState.rawJsonString = data.content;
				if (jsonInput) {
					jsonInput.value = `[Large JSON: ${formatFileSize(data.content.length)}]\n\nContent stored in memory.\nClick "Parse JSON" to re-render.`;
					jsonInput.classList.add("large-file-mode");
					jsonInput.disabled = true;
				}
			} else {
				JsonViewerState.rawJsonString = null;
				if (jsonInput) {
					jsonInput.value = data.content;
					jsonInput.classList.remove("large-file-mode");
					jsonInput.disabled = false;
				}
			}

			parseAndRender(data.content, data.content.length, { fileName, isFile: true, filePath });
		}
	} catch (error) {
		console.error("Failed to load file from path:", error);
		showError("File Load Error", error.message);
	}
}

// Make loadFromFilePath globally available for reload functionality
window.loadFromFilePath = loadFromFilePath;

/**
 * Initialize edit mode toggle handler
 */
function initEditModeToggle() {
	const checkbox = document.getElementById("edit-mode-checkbox");
	if (!checkbox) return;

	// Set initial state from JsonViewerState (default false)
	checkbox.checked = JsonViewerState.editModeEnabled;

	checkbox.addEventListener("change", () => {
		JsonViewerState.editModeEnabled = checkbox.checked;
		// Re-render the tree to show/hide edit controls
		if (JsonViewerState.parsedData && typeof rerenderTree === "function") {
			rerenderTree();
		}
	});
}

/**
 * Initialize all handlers
 */
function initializeApp() {
	// Initialize expanded paths from storage
	JsonViewerState.expandedPaths = getExpandedPaths();
	if (JsonViewerState.expandedPaths.size === 0) {
		JsonViewerState.expandedPaths.add("$");
	}

	// Initialize all handlers
	initFileHandlers(parseAndRender);
	initS3Handlers(parseAndRender);
	initReloadHandler(parseAndRender);
	initSearchHandlers();
	initFormatModalHandlers();
	initNodeToggleListener();
	initPanelResize();
	initEditModeToggle();

	// Initialize JSON editor if available
	if (typeof initJsonEditor === "function") {
		initJsonEditor();
	}

	// Initialize schema modal if available
	if (typeof initSchemaModal === "function") {
		initSchemaModal();
	}

	// Parse button
	const parseBtn = document.getElementById("parse-btn");
	if (parseBtn) {
		parseBtn.addEventListener("click", () => {
			const jsonInput = document.getElementById("json-input");
			const text = JsonViewerState.rawJsonString || (jsonInput ? jsonInput.value.trim() : "");
			if (text) {
				parseAndRender(text, JsonViewerState.currentFileSize);
			}
		});
	}

	// Clear button
	const clearBtn = document.getElementById("clear-btn");
	if (clearBtn) {
		clearBtn.addEventListener("click", clearAll);
	}

	// Check for JSON data passed via URL params
	const urlParams = new URLSearchParams(window.location.search);
	const jsonDataParam = urlParams.get("jsonData");
	const filePathParam = urlParams.get("filePath");
	const titleParam = urlParams.get("title");

	if (filePathParam) {
		// Load from file path
		loadFromFilePath(filePathParam, titleParam);
	} else if (jsonDataParam) {
		try {
			const decodedJson = decodeURIComponent(jsonDataParam);
			const jsonInput = document.getElementById("json-input");
			if (jsonInput) jsonInput.value = decodedJson;
			if (titleParam) {
				document.title = `JSON Viewer - ${titleParam}`;
			}
			setTimeout(() => parseAndRender(decodedJson, null, { fromUrl: true }), 100);
		} catch (e) {
			console.error("Failed to parse JSON data from URL:", e);
		}
	} else {
		// Try to restore from session storage
		restoreFromSessionStorage(parseAndRender);
	}
}

// Make parseAndRender globally available
window.parseAndRender = parseAndRender;

// Initialize when DOM is ready
if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", initializeApp);
} else {
	initializeApp();
}
