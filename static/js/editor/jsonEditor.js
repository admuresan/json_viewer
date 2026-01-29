// See architectural_instructions before making changes
/**
 * JSON Editor Module for JSON Viewer
 * Main entry point for editor functionality.
 * Provides editing capabilities: add/delete entries, undo/redo, file save.
 */

// Editor state
const JsonEditorState = {
	// Undo/redo stacks
	undoStack: [],
	redoStack: [],
	maxUndoSize: 50,

	// Track if there are unsaved changes
	hasUnsavedChanges: false,

	// Currently active edit box (only one at a time for simplicity, but data persists)
	activeEditBoxes: new Map(), // path -> { element, keyValue, contentValue }

	// Whether the file was loaded from disk or S3 (enables save functionality)
	isFileFromDisk: false,

	// Whether the file is from S3 (uses S3 upload for save)
	isS3File: false,

	// Reset editor state
	reset() {
		this.undoStack = [];
		this.redoStack = [];
		this.hasUnsavedChanges = false;
		this.activeEditBoxes.clear();
		this.isFileFromDisk = false;
		this.isS3File = false;
		updateSaveChangesButton();
	},
};

/**
 * Initialize the JSON editor.
 */
function initJsonEditor() {
	initEditorKeyboardShortcuts();

	// Add Save Changes button to header if not exists
	const headerActions = document.querySelector(".header-actions");
	if (headerActions && !document.getElementById("save-changes-btn")) {
		const saveBtn = document.createElement("button");
		saveBtn.id = "save-changes-btn";
		saveBtn.className = "header-btn save-changes-btn";
		saveBtn.title = "Save changes to disk (Ctrl+S)";
		saveBtn.style.display = "none";
		saveBtn.innerHTML = `
			<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
				<polyline points="17 21 17 13 7 13 7 21"></polyline>
				<polyline points="7 3 7 8 15 8"></polyline>
			</svg>
			Save Changes
		`;
		saveBtn.addEventListener("click", saveChangesToDisk);

		// Insert before the Parse JSON button
		const parseBtn = document.getElementById("parse-btn");
		if (parseBtn) {
			headerActions.insertBefore(saveBtn, parseBtn);
		} else {
			headerActions.appendChild(saveBtn);
		}
	}

	// Track when file is loaded from disk
	const originalLoadFromFilePath = window.loadFromFilePath;
	if (originalLoadFromFilePath) {
		window.loadFromFilePath = async function (filePath, title) {
			await originalLoadFromFilePath(filePath, title);
			JsonEditorState.isFileFromDisk = true;
			JsonEditorState.hasUnsavedChanges = false;
			updateSaveChangesButton();
		};
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.JsonEditorState = JsonEditorState;
	window.initJsonEditor = initJsonEditor;
}
