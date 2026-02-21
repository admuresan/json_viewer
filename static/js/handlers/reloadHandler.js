// See architectural_instructions before making changes
/**
 * Reload Handler for JSON Viewer
 * Handles reloading JSON from original source (file, S3, or pasted).
 */

/**
 * Reload JSON from the original source.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 */
async function reloadFromSource(parseAndRender) {
	const state = JsonViewerState;

	if (!state.currentSourceMeta && !state.parsedData) {
		// Nothing to reload
		return;
	}

	const fileNameEl = document.getElementById("file-name");
	const jsonInput = document.getElementById("json-input");

	// Determine reload source
	if (
		state.currentSourceMeta?.isS3 &&
		state.currentSourceMeta.s3Account &&
		state.currentSourceMeta.s3Bucket &&
		state.currentSourceMeta.s3Key
	) {
		// Reload from S3
		showLoading("Reloading from S3...");
		try {
			const response = await fetch((window.APP_BASE_PATH || '') + "/api/s3/download", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					account: state.currentSourceMeta.s3Account,
					bucket: state.currentSourceMeta.s3Bucket,
					key: state.currentSourceMeta.s3Key,
				}),
			});

			const data = await response.json();

			if (!response.ok || !data.success) {
				showError("S3 Reload Error", data.error || "Failed to reload from S3");
				return;
			}

			const content = data.content;
			const size = data.size || content.length;
			state.currentFileSize = size;

			const s3Path = `${state.currentSourceMeta.s3Bucket}/${state.currentSourceMeta.s3Key}`;
			if (fileNameEl) {
				fileNameEl.innerHTML = `<span style="color: #ff9800;">S3:</span> ${s3Path} <span class="file-size">(${formatFileSize(size)})</span>`;
			}

			if (size >= JSON_TREE_CONFIG.HUGE_FILE_THRESHOLD) {
				state.rawJsonString = content;
				if (jsonInput) {
					jsonInput.value = `[Large JSON from S3: ${formatFileSize(size)}]\n\nContent stored in memory to preserve performance.\nClick "Parse JSON" to re-render.`;
					jsonInput.classList.add("large-file-mode");
					jsonInput.disabled = true;
				}
			} else {
				state.rawJsonString = null;
				if (jsonInput) {
					jsonInput.value = content;
					jsonInput.classList.remove("large-file-mode");
					jsonInput.disabled = false;
				}
			}

			// Set editor state for S3 files
			if (typeof JsonEditorState !== "undefined") {
				JsonEditorState.isFileFromDisk = true;
				JsonEditorState.isS3File = true;
				JsonEditorState.hasUnsavedChanges = false;
				if (typeof updateSaveChangesButton === "function") {
					updateSaveChangesButton();
				}
			}

			parseAndRender(content, size, {
				fileName: s3Path,
				isS3: true,
				s3Account: state.currentSourceMeta.s3Account,
				s3Bucket: state.currentSourceMeta.s3Bucket,
				s3Key: state.currentSourceMeta.s3Key,
			});
		} catch (error) {
			showError("S3 Reload Error", error.message);
		}
	} else if (state.currentFilePath) {
		// Reload from server-side file path (loaded via URL param)
		showLoading("Reloading from file path...");
		try {
			if (typeof window.loadFromFilePath === "function") {
				await window.loadFromFilePath(state.currentFilePath);
			} else {
				showError("Reload Error", "File path reload not available");
			}
		} catch (error) {
			showError("File Reload Error", error.message);
		}
	} else if (state.currentSourceMeta?.isFile) {
		// Reload from file - try to get fresh data
		showLoading("Reloading file...");

		const fileInput = document.getElementById("file-input");
		const expectedFileName = state.currentSourceMeta.fileName;

		// Option 1: Use FileSystemFileHandle if available (from drag-drop with File System Access API)
		// This is the only way to get truly fresh data from disk without user interaction
		if (state.currentFileHandle) {
			try {
				const freshFile = await state.currentFileHandle.getFile();
				loadFile(freshFile, parseAndRender, state.currentFileHandle);
				return;
			} catch (err) {
				console.warn("Failed to reload from file handle:", err);
				// Fall through to other methods
			}
		}

		// Option 2: Check if the file input still has a file with the same name
		// Note: This re-reads the same snapshot from when the file was selected,
		// not fresh data from disk. Still useful for re-parsing.
		if (fileInput && fileInput.files && fileInput.files.length > 0) {
			const inputFile = fileInput.files[0];
			if (inputFile.name === expectedFileName) {
				loadFile(inputFile, parseAndRender);
				return;
			}
		}

		// Option 3: File handle and file input not available
		// Prompt user to re-select the file for fresh data
		if (fileInput) {
			const handleReselect = async (e) => {
				const file = e.target.files[0];
				if (file) {
					// Try to get file handle for future reloads (if browser supports it)
					let fileHandle = null;
					if (window.showOpenFilePicker && JsonViewerState.lastOpenFilePickerHandle) {
						fileHandle = JsonViewerState.lastOpenFilePickerHandle;
						JsonViewerState.lastOpenFilePickerHandle = null;
					}
					loadFile(file, parseAndRender, fileHandle);
				}
				fileInput.removeEventListener("change", handleReselect);
			};

			showError(
				"Re-select File to Reload",
				`For security, browsers require re-selecting the file to reload fresh data.\nPlease select "${expectedFileName}" again.`
			);

			setTimeout(() => {
				fileInput.addEventListener("change", handleReselect);
				fileInput.click();
			}, 1000);
		} else {
			showError(
				"File Reload Not Available",
				`Cannot reload the file. Please re-select "${expectedFileName}" using the file picker.`
			);
		}
	} else if (
		state.currentSourceMeta?.pasted ||
		(!state.currentSourceMeta?.isS3 && !state.currentSourceMeta?.isFile)
	) {
		// Re-parse pasted content
		const text = state.rawJsonString || document.getElementById("json-input")?.value.trim();
		if (text) {
			parseAndRender(text, state.currentFileSize, { pasted: true });
		}
	}
}

/**
 * Initialize reload button handler.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 */
function initReloadHandler(parseAndRender) {
	const reloadBtn = document.getElementById("reload-btn");
	if (reloadBtn) {
		reloadBtn.addEventListener("click", () => reloadFromSource(parseAndRender));
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.reloadFromSource = reloadFromSource;
	window.initReloadHandler = initReloadHandler;
}
