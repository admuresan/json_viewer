// See architectural_instructions before making changes
/**
 * Editor Undo/Redo Module for JSON Viewer
 * Handles undo and redo functionality with state management.
 */

/**
 * Push state to undo stack before making changes.
 * @param {string} description - Description of the action.
 */
function pushUndoState(description) {
	if (!JsonViewerState.parsedData) return;

	// Deep clone current state
	const stateCopy = JSON.parse(JSON.stringify(JsonViewerState.parsedData));

	JsonEditorState.undoStack.push({
		data: stateCopy,
		description: description,
		timestamp: Date.now(),
	});

	// Limit undo stack size
	if (JsonEditorState.undoStack.length > JsonEditorState.maxUndoSize) {
		JsonEditorState.undoStack.shift();
	}

	// Clear redo stack when new changes are made
	JsonEditorState.redoStack = [];

	// Mark as having unsaved changes
	JsonEditorState.hasUnsavedChanges = true;
	updateSaveChangesButton();
}

/**
 * Undo the last change.
 */
function undo() {
	if (JsonEditorState.undoStack.length === 0) {
		showEditorNotification("Nothing to undo");
		return;
	}

	// Save current state to redo stack
	const currentState = JSON.parse(JSON.stringify(JsonViewerState.parsedData));
	JsonEditorState.redoStack.push({
		data: currentState,
		description: "Redo",
		timestamp: Date.now(),
	});

	// Pop and apply previous state
	const previousState = JsonEditorState.undoStack.pop();
	JsonViewerState.parsedData = previousState.data;

	// Re-render the tree
	rerenderTree();

	showEditorNotification(`Undone: ${previousState.description}`);

	// Update unsaved changes status
	if (JsonEditorState.undoStack.length === 0) {
		JsonEditorState.hasUnsavedChanges = false;
	}
	updateSaveChangesButton();
}

/**
 * Redo the last undone change.
 */
function redo() {
	if (JsonEditorState.redoStack.length === 0) {
		showEditorNotification("Nothing to redo");
		return;
	}

	// Save current state to undo stack
	const currentState = JSON.parse(JSON.stringify(JsonViewerState.parsedData));
	JsonEditorState.undoStack.push({
		data: currentState,
		description: "Undo",
		timestamp: Date.now(),
	});

	// Pop and apply redo state
	const redoState = JsonEditorState.redoStack.pop();
	JsonViewerState.parsedData = redoState.data;

	// Re-render the tree
	rerenderTree();

	showEditorNotification("Redone");

	JsonEditorState.hasUnsavedChanges = true;
	updateSaveChangesButton();
}

/**
 * Initialize keyboard shortcuts for undo/redo.
 */
function initEditorKeyboardShortcuts() {
	document.addEventListener("keydown", (e) => {
		// Don't trigger if user is typing in an input
		const target = e.target;
		const isInput =
			target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.contentEditable === "true";

		if (e.ctrlKey || e.metaKey) {
			if (e.key === "z" && !e.shiftKey) {
				// Ctrl+Z - Undo
				if (!isInput || e.target.closest(".json-edit-box")) {
					// Allow undo even in edit boxes
					e.preventDefault();
					undo();
				}
			} else if ((e.key === "z" && e.shiftKey) || e.key === "y") {
				// Ctrl+Shift+Z or Ctrl+Y - Redo
				if (!isInput || e.target.closest(".json-edit-box")) {
					e.preventDefault();
					redo();
				}
			} else if (e.key === "s") {
				// Ctrl+S - Save
				if (JsonEditorState.isFileFromDisk && JsonEditorState.hasUnsavedChanges) {
					e.preventDefault();
					saveChangesToDisk();
				}
			}
		}
	});
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.pushUndoState = pushUndoState;
	window.undo = undo;
	window.redo = redo;
	window.initEditorKeyboardShortcuts = initEditorKeyboardShortcuts;
}
