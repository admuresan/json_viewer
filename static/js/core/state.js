// See architectural_instructions before making changes
/**
 * Global State Management for JSON Viewer
 * Centralized state that all modules can access and modify.
 */

const JsonViewerState = {
	// Raw JSON string for large files (not in textarea)
	rawJsonString: null,

	// Parsed JSON data
	parsedData: null,

	// Current file size in bytes
	currentFileSize: null,

	// Source metadata for reload functionality
	currentSourceMeta: null,

	// File object reference for reload
	currentFileObject: null,

	// FileSystemFileHandle for persistent file access (drag-drop)
	currentFileHandle: null,

	// File path for server-side file loading (from URL param)
	currentFilePath: null,

	// Track expanded paths in the tree
	expandedPaths: new Set(["$"]),

	// Track paths that were injected for navigation (not rendered by pagination)
	injectedNavigationPaths: new Set(),

	// Current path segments for search
	currentPathSegments: [],

	// Active dropdown reference
	activeDropdown: null,

	// Format modal state
	currentStringValue: null,
	wordWrapEnabled: true,

	// Edit mode toggle - when false, hides add/edit/delete UI elements
	editModeEnabled: false,

	// Reset all state
	reset() {
		this.rawJsonString = null;
		this.parsedData = null;
		this.currentFileSize = null;
		this.currentSourceMeta = null;
		this.currentFileObject = null;
		this.currentFileHandle = null;
		this.currentFilePath = null;
		this.expandedPaths = new Set(["$"]);
		this.injectedNavigationPaths = new Set();
		this.currentPathSegments = [];
		this.activeDropdown = null;
		this.currentStringValue = null;
		// Note: editModeEnabled is intentionally NOT reset - it's a UI preference
	},
};

// Session storage keys
const SESSION_KEYS = {
	DATA: "json_viewer_data",
	META: "json_viewer_meta",
	EXPANDED: "json_viewer_expanded",
	SEARCH: "json_viewer_search",
};

// Export for use in other modules
if (typeof window !== "undefined") {
	window.JsonViewerState = JsonViewerState;
	window.SESSION_KEYS = SESSION_KEYS;
}
