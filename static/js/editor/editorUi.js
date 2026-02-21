// See architectural_instructions before making changes
/**
 * Editor UI Module for JSON Viewer
 * Handles UI components for editing JSON: edit boxes, notifications, save functionality.
 */

/**
 * Create an edit box UI element for adding entries.
 * @param {HTMLElement} container - Container element to append to.
 * @param {string} parentPath - Path to the parent container.
 * @param {boolean} isArray - Whether parent is an array.
 * @param {function} onSave - Callback when save is clicked.
 * @param {function} onDiscard - Callback when discard is clicked.
 * @returns {HTMLElement} The edit box element.
 */
function createEditBox(container, parentPath, isArray, onSave, onDiscard) {
	// Check if edit box already exists for this path
	const existingBox = JsonEditorState.activeEditBoxes.get(parentPath);
	if (existingBox && existingBox.element && existingBox.element.parentNode) {
		// Return existing box, don't create new one
		return existingBox.element;
	}

	const editBox = document.createElement("div");
	editBox.className = "json-edit-box";
	editBox.dataset.parentPath = parentPath;

	let keyInput = null;
	let valueInput = null;

	if (isArray) {
		// Array: only value input
		editBox.innerHTML = `
			<div class="json-edit-box-content">
				<div class="json-edit-box-row">
					<label class="json-edit-label">Value:</label>
					<textarea class="json-edit-input json-edit-value" placeholder='Enter value (JSON or text)...'></textarea>
				</div>
			</div>
			<div class="json-edit-box-actions">
				<button class="json-edit-btn json-edit-save" title="Save (Enter)">✓</button>
				<button class="json-edit-btn json-edit-discard" title="Discard (Escape)">✕</button>
			</div>
			<div class="json-edit-error" style="display: none;"></div>
		`;
		valueInput = editBox.querySelector(".json-edit-value");
	} else {
		// Object: key + value inputs
		editBox.innerHTML = `
			<div class="json-edit-box-content">
				<div class="json-edit-box-row">
					<label class="json-edit-label">Key:</label>
					<input type="text" class="json-edit-input json-edit-key" placeholder="Enter key name...">
				</div>
				<div class="json-edit-box-row">
					<label class="json-edit-label">Value:</label>
					<textarea class="json-edit-input json-edit-value" placeholder='Enter value (JSON or text)...'></textarea>
				</div>
			</div>
			<div class="json-edit-box-actions">
				<button class="json-edit-btn json-edit-save" title="Save (Enter)">✓</button>
				<button class="json-edit-btn json-edit-discard" title="Discard (Escape)">✕</button>
			</div>
			<div class="json-edit-error" style="display: none;"></div>
		`;
		keyInput = editBox.querySelector(".json-edit-key");
		valueInput = editBox.querySelector(".json-edit-value");
	}

	const errorEl = editBox.querySelector(".json-edit-error");
	const saveBtn = editBox.querySelector(".json-edit-save");
	const discardBtn = editBox.querySelector(".json-edit-discard");

	// Store reference in state
	const boxState = {
		element: editBox,
		keyValue: "",
		contentValue: "",
	};
	JsonEditorState.activeEditBoxes.set(parentPath, boxState);

	// Preserve values while navigating
	if (keyInput) {
		keyInput.addEventListener("input", () => {
			boxState.keyValue = keyInput.value;
		});
	}
	valueInput.addEventListener("input", () => {
		boxState.contentValue = valueInput.value;
	});

	// Handle save
	const handleSave = () => {
		const key = keyInput ? keyInput.value.trim() : null;
		const valueText = valueInput.value;
		const parsed = parseInputValue(valueText);

		if (parsed.error) {
			errorEl.textContent = parsed.error;
			errorEl.style.display = "block";
			return;
		}

		// Validate key for objects
		if (!isArray && (!key || key === "")) {
			errorEl.textContent = "Key is required";
			errorEl.style.display = "block";
			return;
		}

		// Attempt to add entry
		const result = addEntry(parentPath, key, parsed.value);
		if (!result.success) {
			errorEl.textContent = result.error;
			errorEl.style.display = "block";
			return;
		}

		// Validate entire JSON is still valid
		const validation = validateJson();
		if (!validation.valid) {
			errorEl.textContent = `Invalid JSON: ${validation.error}`;
			errorEl.style.display = "block";
			// Undo the change
			undo();
			return;
		}

		// Success - clean up and re-render
		JsonEditorState.activeEditBoxes.delete(parentPath);
		if (onSave) onSave();
		rerenderTree();
	};

	// Handle discard
	const handleDiscard = () => {
		JsonEditorState.activeEditBoxes.delete(parentPath);
		editBox.remove();
		if (onDiscard) onDiscard();
	};

	saveBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		handleSave();
	});

	discardBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		handleDiscard();
	});

	// Keyboard shortcuts
	editBox.addEventListener("keydown", (e) => {
		if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			handleDiscard();
		} else if (e.key === "Enter" && e.ctrlKey) {
			e.preventDefault();
			e.stopPropagation();
			handleSave();
		}
	});

	// Stop propagation to prevent closing when clicking inside
	editBox.addEventListener("click", (e) => {
		e.stopPropagation();
	});

	container.appendChild(editBox);

	// Focus the first input
	if (keyInput) {
		keyInput.focus();
	} else {
		valueInput.focus();
	}

	return editBox;
}

/**
 * Remove an edit box from the DOM but preserve its data.
 * @param {string} parentPath - Path identifier.
 */
function preserveEditBox(parentPath) {
	const boxState = JsonEditorState.activeEditBoxes.get(parentPath);
	if (boxState && boxState.element) {
		// Values are already stored in boxState
		boxState.element.remove();
		boxState.element = null;
	}
}

/**
 * Restore an edit box if it was previously created.
 * @param {HTMLElement} container - Container to restore into.
 * @param {string} parentPath - Path identifier.
 * @param {boolean} isArray - Whether parent is an array.
 * @param {function} onSave - Save callback.
 * @param {function} onDiscard - Discard callback.
 * @returns {HTMLElement|null} The restored edit box or null.
 */
function restoreEditBox(container, parentPath, isArray, onSave, onDiscard) {
	const boxState = JsonEditorState.activeEditBoxes.get(parentPath);
	if (!boxState) return null;

	// Create new element with preserved values
	const editBox = createEditBox(container, parentPath, isArray, onSave, onDiscard);

	const keyInput = editBox.querySelector(".json-edit-key");
	const valueInput = editBox.querySelector(".json-edit-value");

	if (keyInput && boxState.keyValue) {
		keyInput.value = boxState.keyValue;
	}
	if (valueInput && boxState.contentValue) {
		valueInput.value = boxState.contentValue;
	}

	return editBox;
}

/**
 * Re-render the JSON tree while preserving expanded state, scroll position, and injected nodes.
 */
function rerenderTree() {
	const jsonOutput = document.getElementById("json-output");
	if (!jsonOutput || !JsonViewerState.parsedData) return;

	// Save scroll position
	const scrollContainer = jsonOutput.closest(".json-output-container") || jsonOutput.parentElement || jsonOutput;
	const scrollTop = scrollContainer.scrollTop;
	const scrollLeft = scrollContainer.scrollLeft;

	// Save current expanded paths from state
	const expandedPaths = new Set(JsonViewerState.expandedPaths || []);

	// Also collect currently expanded paths directly from DOM (in case state is stale)
	const expandedNodes = jsonOutput.querySelectorAll(".json-tree-children:not(.collapsed)");
	expandedNodes.forEach((node) => {
		const treeNode = node.closest(".json-tree-node");
		if (treeNode && treeNode.dataset.path) {
			expandedPaths.add(treeNode.dataset.path);
		}
	});

	// Save injected navigation paths (filter out deleted paths)
	const injectedPaths = new Set();
	if (JsonViewerState.injectedNavigationPaths) {
		for (const path of JsonViewerState.injectedNavigationPaths) {
			if (typeof pathExistsInData === "function" && pathExistsInData(path)) {
				injectedPaths.add(path);
			}
		}
		JsonViewerState.injectedNavigationPaths = injectedPaths;
	}

	// Clear and re-render
	jsonOutput.innerHTML = "";
	jsonOutput.appendChild(window.renderer.renderTree(JsonViewerState.parsedData, "$"));

	// IMPORTANT: Order matters here!
	// 1. First inject nodes that were navigated to via search (they may be in "Load more" sections)
	// 2. Then expand all the saved expanded paths
	// This ensures injected nodes exist before we try to expand them

	if (injectedPaths.size > 0 && typeof restoreInjectedNodesAndExpand === "function") {
		// Use combined restore function that handles both injection and expansion
		restoreInjectedNodesAndExpand(injectedPaths, expandedPaths).then(() => {
			scrollContainer.scrollTop = scrollTop;
			scrollContainer.scrollLeft = scrollLeft;
		});
	} else if (injectedPaths.size > 0 && typeof restoreInjectedNodes === "function") {
		// Fallback: inject first, then expand
		restoreInjectedNodes().then(() => {
			if (expandedPaths.size > 0) {
				restoreExpandedPathsSync(expandedPaths);
			}
			scrollContainer.scrollTop = scrollTop;
			scrollContainer.scrollLeft = scrollLeft;
		});
	} else {
		// No injected nodes - just restore expanded paths
		if (expandedPaths.size > 0) {
			restoreExpandedPathsSync(expandedPaths);
		}
		requestAnimationFrame(() => {
			scrollContainer.scrollTop = scrollTop;
			scrollContainer.scrollLeft = scrollLeft;
		});
	}

	// Update header to show unsaved indicator
	updateSaveChangesButton();
}

/**
 * Synchronously restore expanded paths in the tree.
 * @param {Set<string>} paths - Set of paths to expand.
 */
function restoreExpandedPathsSync(paths) {
	// Sort paths by depth so we expand parents before children
	const sortedPaths = Array.from(paths).sort((a, b) => {
		const depthA = (a.match(/\./g) || []).length + (a.match(/\[/g) || []).length;
		const depthB = (b.match(/\./g) || []).length + (b.match(/\[/g) || []).length;
		return depthA - depthB;
	});

	for (const path of sortedPaths) {
		expandNodeByPath(path);
	}

	// Update the state
	JsonViewerState.expandedPaths = paths;
}

/**
 * Expand a single node by its path.
 * @param {string} pathString - The path to expand.
 */
function expandNodeByPath(pathString) {
	const treeContainer = document.querySelector(".json-tree");
	if (!treeContainer) return;

	// Try to find the node by data-path attribute first
	const targetNode = treeContainer.querySelector(`.json-tree-node[data-path="${CSS.escape(pathString)}"]`);
	if (targetNode) {
		const children = targetNode.querySelector(":scope > .json-tree-children");
		const toggle = targetNode.querySelector(":scope > .json-tree-line .json-tree-toggle");

		if (children && children.classList.contains("collapsed") && toggle) {
			// Simulate click to expand
			toggle.click();
		}
		return;
	}

	// Fallback: navigate through the path segments
	const segments = parsePathString ? parsePathString(pathString) : [];
	if (segments.length === 0 && pathString === "$") {
		// Expand root
		const rootNode = treeContainer.firstElementChild;
		if (rootNode) {
			const children = rootNode.querySelector(":scope > .json-tree-children");
			const toggle = rootNode.querySelector(":scope > .json-tree-line .json-tree-toggle");
			if (children && children.classList.contains("collapsed") && toggle) {
				toggle.click();
			}
		}
	}
}

/**
 * Update the Save Changes button visibility.
 */
function updateSaveChangesButton() {
	const saveBtn = document.getElementById("save-changes-btn");
	if (!saveBtn) return;

	if (JsonEditorState.isFileFromDisk && JsonEditorState.hasUnsavedChanges) {
		saveBtn.style.display = "inline-flex";
		saveBtn.classList.add("has-changes");
	} else if (JsonEditorState.isFileFromDisk) {
		saveBtn.style.display = "inline-flex";
		saveBtn.classList.remove("has-changes");
	} else {
		saveBtn.style.display = "none";
	}
}

/**
 * Save changes to disk or S3.
 * Supports multiple save mechanisms based on how the file was loaded:
 * - Server file path (URL param): Uses /api/write-file
 * - File System Access API (drag-drop/picker): Uses FileSystemFileHandle
 * - S3 files: Uses /api/s3/upload
 * - Fallback: Downloads the file
 */
async function saveChangesToDisk() {
	if (!JsonViewerState.parsedData) {
		showEditorNotification("No data to save", "error");
		return;
	}

	const jsonString = JSON.stringify(JsonViewerState.parsedData, null, 2);

	try {
		// Option 1: Server-side file path (from URL param)
		if (JsonViewerState.currentFilePath) {
			await saveViaServerApi(jsonString);
			return;
		}

		// Option 2: S3 file
		if (JsonEditorState.isS3File && JsonViewerState.currentSourceMeta?.isS3) {
			await saveToS3(jsonString);
			return;
		}

		// Option 3: File System Access API (from drag-drop or file picker with handle)
		if (JsonViewerState.currentFileHandle) {
			await saveViaFileHandle(jsonString);
			return;
		}

		// Option 4: Fallback - download the file
		await saveViaDownload(jsonString);
	} catch (error) {
		showEditorNotification(`Save failed: ${error.message}`, "error");
	}
}

/**
 * Save via server API (for files loaded via URL param).
 */
async function saveViaServerApi(jsonString) {
	const response = await fetch((window.APP_BASE_PATH || '') + "/api/write-file", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			filePath: JsonViewerState.currentFilePath,
			content: jsonString,
		}),
	});

	const result = await response.json();

	if (result.success) {
		markSaveComplete();
		showEditorNotification("Changes saved to disk");
	} else {
		showEditorNotification(`Save failed: ${result.error}`, "error");
	}
}

/**
 * Save via File System Access API (for files with FileSystemFileHandle).
 */
async function saveViaFileHandle(jsonString) {
	try {
		const writable = await JsonViewerState.currentFileHandle.createWritable();
		await writable.write(jsonString);
		await writable.close();
		markSaveComplete();
		showEditorNotification("Changes saved to file");
	} catch (error) {
		if (error.name === "NotAllowedError") {
			// Permission denied - try to request permission
			try {
				const permission = await JsonViewerState.currentFileHandle.requestPermission({ mode: "readwrite" });
				if (permission === "granted") {
					// Retry save
					const writable = await JsonViewerState.currentFileHandle.createWritable();
					await writable.write(jsonString);
					await writable.close();
					markSaveComplete();
					showEditorNotification("Changes saved to file");
				} else {
					// Fall back to download
					await saveViaDownload(jsonString);
				}
			} catch (permError) {
				// Fall back to download
				await saveViaDownload(jsonString);
			}
		} else {
			throw error;
		}
	}
}

/**
 * Save to S3.
 */
async function saveToS3(jsonString) {
	const meta = JsonViewerState.currentSourceMeta;
	if (!meta?.s3Account || !meta?.s3Bucket || !meta?.s3Key) {
		showEditorNotification("Missing S3 metadata for save", "error");
		return;
	}

	const response = await fetch((window.APP_BASE_PATH || '') + "/api/s3/upload", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			account: meta.s3Account,
			bucket: meta.s3Bucket,
			key: meta.s3Key,
			content: jsonString,
		}),
	});

	const result = await response.json();

	if (result.success) {
		markSaveComplete();
		showEditorNotification("Changes saved to S3");
	} else {
		showEditorNotification(`S3 save failed: ${result.error}`, "error");
	}
}

/**
 * Save via download (fallback when no direct save is available).
 */
async function saveViaDownload(jsonString) {
	const fileName = JsonViewerState.currentSourceMeta?.fileName || "data.json";
	const blob = new Blob([jsonString], { type: "application/json" });
	const url = URL.createObjectURL(blob);

	const a = document.createElement("a");
	a.href = url;
	a.download = fileName;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	URL.revokeObjectURL(url);

	markSaveComplete();
	showEditorNotification(`Downloaded as ${fileName}`);
}

/**
 * Mark save as complete and reset unsaved state.
 */
function markSaveComplete() {
	JsonEditorState.hasUnsavedChanges = false;
	JsonEditorState.undoStack = [];
	JsonEditorState.redoStack = [];
	updateSaveChangesButton();
}

/**
 * Show a notification message.
 * @param {string} message - Message to show.
 * @param {string} type - 'success' or 'error'.
 */
function showEditorNotification(message, type = "success") {
	const notification = document.createElement("div");
	notification.className = `json-editor-notification ${type}`;
	notification.textContent = message;

	document.body.appendChild(notification);

	// Animate in
	requestAnimationFrame(() => {
		notification.classList.add("visible");
	});

	// Remove after delay
	setTimeout(() => {
		notification.classList.remove("visible");
		setTimeout(() => notification.remove(), 300);
	}, 2500);
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.createEditBox = createEditBox;
	window.preserveEditBox = preserveEditBox;
	window.restoreEditBox = restoreEditBox;
	window.rerenderTree = rerenderTree;
	window.updateSaveChangesButton = updateSaveChangesButton;
	window.saveChangesToDisk = saveChangesToDisk;
	window.showEditorNotification = showEditorNotification;
}
