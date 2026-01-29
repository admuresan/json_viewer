// See architectural_instructions before making changes
/**
 * Tree Configuration for JSON Viewer
 * Centralized configuration constants for the JSON tree renderer.
 */

const JSON_TREE_CONFIG = {
	LARGE_FILE_THRESHOLD: 1 * 1024 * 1024, // 1 MB - show warning
	HUGE_FILE_THRESHOLD: 1 * 1024 * 1024, // 1 MB - skip textarea population (lowered from 5MB)
	ARRAY_PAGE_SIZE: 30, // Items to show per "page" in arrays (reduced for performance)
	RENDER_CHUNK_SIZE: 10, // Items to render per animation frame (reduced for smoother UI)
	MAX_INITIAL_DEPTH: 2, // Max depth to auto-expand on load
	STRING_TRUNCATE_LENGTH: 100, // Max chars for inline strings
	LARGE_NODE_THRESHOLD: 50, // Show loading indicator for nodes with more children (lowered)
};

// Export for use in other modules
if (typeof window !== "undefined") {
	window.JSON_TREE_CONFIG = JSON_TREE_CONFIG;
}
