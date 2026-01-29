// See architectural_instructions before making changes
/**
 * File Handler for JSON Viewer
 * Handles file upload, drag & drop, and paste functionality.
 */

/**
 * Load file content and parse it.
 * @param {File} file - File object to load.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 * @param {FileSystemFileHandle} [fileHandle] - Optional file handle for reload/save support.
 */
function loadFile(file, parseAndRender, fileHandle = null) {
	const size = file.size;
	JsonViewerState.currentFileSize = size;
	JsonViewerState.currentFileObject = file; // Store file object for reload

	// Store file handle if provided (enables reload/save support)
	if (fileHandle) {
		JsonViewerState.currentFileHandle = fileHandle;
	}

	const fileNameEl = document.getElementById("file-name");
	const jsonInput = document.getElementById("json-input");

	if (fileNameEl) {
		fileNameEl.innerHTML = `${file.name} <span class="file-size">(${formatFileSize(size)}, ${formatCharCount(0)})</span>`;
	}

	showLoading("Reading file...", formatFileSize(size));

	const reader = new FileReader();
	reader.onload = (e) => {
		const content = e.target.result;

		if (fileNameEl) {
			fileNameEl.innerHTML = `${file.name} <span class="file-size">(${formatFileSize(size)}, ${formatCharCount(content.length)})</span>`;
		}

		if (size >= JSON_TREE_CONFIG.HUGE_FILE_THRESHOLD) {
			JsonViewerState.rawJsonString = content;
			if (jsonInput) {
				jsonInput.value = `[Large JSON: ${formatFileSize(size)}, ${formatCharCount(content.length)}]\n\nContent stored in memory to preserve performance.\nClick "Parse JSON" to re-render.`;
				jsonInput.classList.add("large-file-mode");
				jsonInput.disabled = true;
			}
		} else {
			JsonViewerState.rawJsonString = null;
			if (jsonInput) {
				jsonInput.value = content;
				jsonInput.classList.remove("large-file-mode");
				jsonInput.disabled = false;
			}
		}

		// Mark as file from disk for editor functionality
		if (typeof JsonEditorState !== "undefined") {
			JsonEditorState.isFileFromDisk = true;
			JsonEditorState.hasUnsavedChanges = false;
			if (typeof updateSaveChangesButton === "function") {
				updateSaveChangesButton();
			}
		}

		parseAndRender(content, size, {
			fileName: file.name,
			isFile: true,
			hasFileHandle: !!fileHandle || !!JsonViewerState.currentFileHandle,
		});
	};

	reader.onerror = () => {
		showError("File Read Error", `Failed to read file: ${file.name}`);
	};

	reader.readAsText(file);
}

/**
 * Handle paste event for large JSON data.
 * @param {ClipboardEvent} e - Paste event.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 */
function handlePaste(e, parseAndRender) {
	const clipboardData = e.clipboardData || window.clipboardData;
	const pastedText = clipboardData.getData("text");
	const size = pastedText.length;
	const jsonInput = document.getElementById("json-input");

	JsonViewerState.currentFileSize = null;

	if (size >= JSON_TREE_CONFIG.HUGE_FILE_THRESHOLD) {
		e.preventDefault();
		JsonViewerState.rawJsonString = pastedText;
		if (jsonInput) {
			jsonInput.value = `[Large JSON: ${formatFileSize(size)}, ${formatCharCount(size)}]\n\nContent stored in memory to preserve performance.\nClick "Parse JSON" to render.`;
			jsonInput.classList.add("large-file-mode");
			jsonInput.disabled = true;
		}

		parseAndRender(pastedText, null, { pasted: true });
	} else {
		JsonViewerState.rawJsonString = null;
		if (jsonInput) {
			jsonInput.classList.remove("large-file-mode");
			jsonInput.disabled = false;
		}
		setTimeout(() => {
			const text = jsonInput ? jsonInput.value.trim() : "";
			if (text) {
				parseAndRender(text, null, { pasted: true });
			}
		}, 100);
	}
}

/**
 * Initialize file input and drag & drop handlers.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 */
function initFileHandlers(parseAndRender) {
	const fileInput = document.getElementById("file-input");
	const fileLabel = document.getElementById("file-label");
	const jsonInput = document.getElementById("json-input");

	// File input change
	if (fileInput) {
		fileInput.addEventListener("change", async (e) => {
			const file = e.target.files[0];
			if (file) {
				// Try to get FileSystemFileHandle via showOpenFilePicker if available
				// This enables save-back functionality
				let fileHandle = null;
				if (window.showOpenFilePicker && JsonViewerState.lastOpenFilePickerHandle) {
					// If file was selected via showOpenFilePicker, we already have the handle
					fileHandle = JsonViewerState.lastOpenFilePickerHandle;
					JsonViewerState.lastOpenFilePickerHandle = null;
				}
				loadFile(file, parseAndRender, fileHandle);
			}
		});
	}

	// Drag and drop
	if (fileLabel) {
		fileLabel.addEventListener("dragover", (e) => {
			e.preventDefault();
			fileLabel.classList.add("drag-over");
		});

		fileLabel.addEventListener("dragleave", () => {
			fileLabel.classList.remove("drag-over");
		});

		fileLabel.addEventListener("drop", async (e) => {
			e.preventDefault();
			fileLabel.classList.remove("drag-over");

			const items = e.dataTransfer.items;
			let fileHandle = null;
			let file = null;

			// Try to get FileSystemFileHandle for persistent access (allows reload/save)
			if (items && items.length > 0 && items[0].getAsFileSystemHandle) {
				try {
					fileHandle = await items[0].getAsFileSystemHandle();
					if (fileHandle && fileHandle.kind === "file") {
						file = await fileHandle.getFile();
					}
				} catch (err) {
					console.warn("File System Access API not available, falling back to File object", err);
					fileHandle = null;
				}
			}

			// Fallback to regular File object
			if (!file) {
				file = e.dataTransfer.files[0];
				fileHandle = null;
			}

			if (file && (file.type === "application/json" || file.name.endsWith(".json"))) {
				loadFile(file, parseAndRender, fileHandle);
			}
		});
	}

	// Handle paste event
	if (jsonInput) {
		jsonInput.addEventListener("paste", (e) => handlePaste(e, parseAndRender));

		// Keyboard shortcut: Ctrl/Cmd + Enter to parse
		jsonInput.addEventListener("keydown", (e) => {
			if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
				e.preventDefault();
				const text = JsonViewerState.rawJsonString || jsonInput.value.trim();
				if (text) {
					parseAndRender(text, JsonViewerState.currentFileSize);
				}
			}
		});
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.loadFile = loadFile;
	window.handlePaste = handlePaste;
	window.initFileHandlers = initFileHandlers;
}
