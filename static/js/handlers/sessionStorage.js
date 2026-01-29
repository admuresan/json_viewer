// See architectural_instructions before making changes
/**
 * Session Storage Management for JSON Viewer
 * Handles persistence of JSON data and state across page refresh.
 */

/**
 * Save JSON to session storage for persistence across page refresh.
 * @param {string} jsonString - JSON string to save.
 * @param {object} meta - Metadata about the source.
 */
function saveToSessionStorage(jsonString, meta = {}) {
	try {
		// Track current source meta for reload functionality
		if (!meta.isRestore) {
			JsonViewerState.currentSourceMeta = { ...meta };
		}

		// Only save if not too large (sessionStorage has ~5MB limit)
		if (jsonString.length < 4 * 1024 * 1024) {
			// 4MB limit
			// If this is a restore from session storage, don't touch expanded paths
			if (meta.isRestore) {
				sessionStorage.setItem(SESSION_KEYS.DATA, jsonString);
				sessionStorage.setItem(SESSION_KEYS.META, JSON.stringify(meta));
				return;
			}

			// Check if this is new JSON data (different from what's saved)
			const existingJson = sessionStorage.getItem(SESSION_KEYS.DATA);
			const isNewData = !existingJson || existingJson !== jsonString;

			sessionStorage.setItem(SESSION_KEYS.DATA, jsonString);
			sessionStorage.setItem(SESSION_KEYS.META, JSON.stringify(meta));

			// Clear expanded paths if this is new data (not a refresh)
			if (isNewData) {
				sessionStorage.removeItem(SESSION_KEYS.EXPANDED);
				JsonViewerState.expandedPaths = new Set(["$"]); // Root is always expanded
				saveExpandedPaths(JsonViewerState.expandedPaths);
			}
		}
	} catch (e) {
		console.warn("Failed to save to sessionStorage:", e);
	}
}

/**
 * Restore JSON from session storage on page load.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 * @returns {boolean} Whether restore was successful.
 */
function restoreFromSessionStorage(parseAndRender) {
	try {
		const savedJson = sessionStorage.getItem(SESSION_KEYS.DATA);
		const savedMeta = sessionStorage.getItem(SESSION_KEYS.META);

		if (savedJson) {
			const meta = savedMeta ? JSON.parse(savedMeta) : {};
			const size = savedJson.length;
			JsonViewerState.currentFileSize = meta.fileSize || size;

			// Restore source meta for reload functionality
			JsonViewerState.currentSourceMeta = { ...meta };

			// Restore file path if present (for server-side file loading)
			if (meta.filePath) {
				JsonViewerState.currentFilePath = meta.filePath;
			}

			const fileNameEl = document.getElementById("file-name");
			const jsonInput = document.getElementById("json-input");

			// Update file name display if there was one
			if (meta.fileName && fileNameEl) {
				if (meta.isS3) {
					fileNameEl.innerHTML = `<span style="color: #ff9800;">S3:</span> ${meta.fileName} <span class="file-size">(${formatFileSize(JsonViewerState.currentFileSize)})</span>`;
				} else {
					fileNameEl.innerHTML = `${meta.fileName} <span class="file-size">(${formatFileSize(JsonViewerState.currentFileSize)}, ${formatCharCount(size)})</span>`;
				}
			}

			// Handle large files
			if (size >= JSON_TREE_CONFIG.HUGE_FILE_THRESHOLD) {
				JsonViewerState.rawJsonString = savedJson;
				if (jsonInput) {
					jsonInput.value = `[Restored JSON: ${formatFileSize(size)}, ${formatCharCount(size)}]\n\nContent restored from previous session.\nClick "Parse JSON" to re-render.`;
					jsonInput.classList.add("large-file-mode");
					jsonInput.disabled = true;
				}
			} else {
				JsonViewerState.rawJsonString = null;
				if (jsonInput) {
					jsonInput.value = savedJson;
					jsonInput.classList.remove("large-file-mode");
					jsonInput.disabled = false;
				}
			}

			// Restore editor state for save functionality
			if (typeof JsonEditorState !== "undefined") {
				if (meta.isFile || meta.filePath) {
					JsonEditorState.isFileFromDisk = true;
					JsonEditorState.isS3File = false;
				} else if (meta.isS3) {
					JsonEditorState.isFileFromDisk = true;
					JsonEditorState.isS3File = true;
				} else {
					// Pasted content - no save button
					JsonEditorState.isFileFromDisk = false;
					JsonEditorState.isS3File = false;
				}
				JsonEditorState.hasUnsavedChanges = false;
				if (typeof updateSaveChangesButton === "function") {
					updateSaveChangesButton();
				}
			}

			// Parse and render - pass isRestore flag to preserve expanded state
			parseAndRender(savedJson, JsonViewerState.currentFileSize, {
				isRestore: true,
				fileName: meta.fileName,
				isS3: meta.isS3,
				isFile: meta.isFile,
				filePath: meta.filePath,
				s3Account: meta.s3Account,
				s3Bucket: meta.s3Bucket,
				s3Key: meta.s3Key,
				pasted: meta.pasted,
			}).then(() => {
				// Restore expanded nodes and search state after rendering
				requestAnimationFrame(() => {
					setTimeout(() => {
						restoreExpandedNodes();
						restoreSearchState();
					}, 100);
				});
			});
			return true;
		}
	} catch (e) {
		console.warn("Failed to restore from sessionStorage:", e);
	}
	return false;
}

/**
 * Clear all session storage data.
 */
function clearSessionStorage() {
	sessionStorage.removeItem(SESSION_KEYS.DATA);
	sessionStorage.removeItem(SESSION_KEYS.META);
	sessionStorage.removeItem(SESSION_KEYS.EXPANDED);
	sessionStorage.removeItem(SESSION_KEYS.SEARCH);
}

/**
 * Save expanded paths to session storage.
 * @param {Set} paths - Set of expanded paths.
 */
function saveExpandedPaths(paths) {
	try {
		sessionStorage.setItem(SESSION_KEYS.EXPANDED, JSON.stringify(Array.from(paths)));
	} catch (e) {
		console.warn("Failed to save expanded paths:", e);
	}
}

/**
 * Get expanded paths from session storage.
 * @returns {Set} Set of expanded paths.
 */
function getExpandedPaths() {
	try {
		const saved = sessionStorage.getItem(SESSION_KEYS.EXPANDED);
		return saved ? new Set(JSON.parse(saved)) : new Set();
	} catch (e) {
		return new Set();
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.saveToSessionStorage = saveToSessionStorage;
	window.restoreFromSessionStorage = restoreFromSessionStorage;
	window.clearSessionStorage = clearSessionStorage;
	window.saveExpandedPaths = saveExpandedPaths;
	window.getExpandedPaths = getExpandedPaths;
}
