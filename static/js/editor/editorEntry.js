// See architectural_instructions before making changes
/**
 * Editor Entry Module for JSON Viewer
 * Handles adding and deleting entries in JSON structures.
 */

/**
 * Parse a JSONPath string into segments.
 * Note: Uses parsePathString from utils.js if available.
 * @param {string} path - Path like $.foo.bar[0].
 * @returns {string[]} Array of path segments.
 */
function parsePathSegments(path) {
	// Use the utility function if available
	if (typeof parsePathString === "function") {
		return parsePathString(path);
	}

	const segments = [];
	let p = path.startsWith("$") ? path.substring(1) : path;

	const regex = /\.([^.\[\]]+)|\[(\d+)\]/g;
	let match;
	while ((match = regex.exec(p)) !== null) {
		if (match[1] !== undefined) {
			segments.push(match[1]);
		} else if (match[2] !== undefined) {
			segments.push(match[2]);
		}
	}
	return segments;
}

/**
 * Navigate to a path in the parsed data and return the parent and key.
 * @param {string} path - JSONPath like $.foo.bar[0].
 * @returns {{ parent: object, key: string|number, value: any } | null}
 */
function navigateToPath(path) {
	if (!JsonViewerState.parsedData) return null;

	const segments = parsePathSegments(path);
	if (segments.length === 0) {
		return { parent: null, key: null, value: JsonViewerState.parsedData };
	}

	let current = JsonViewerState.parsedData;
	for (let i = 0; i < segments.length - 1; i++) {
		const segment = segments[i];
		if (Array.isArray(current)) {
			const idx = parseInt(segment, 10);
			if (isNaN(idx) || idx < 0 || idx >= current.length) return null;
			current = current[idx];
		} else if (typeof current === "object" && current !== null) {
			if (!(segment in current)) return null;
			current = current[segment];
		} else {
			return null;
		}
	}

	const lastKey = segments[segments.length - 1];
	const key = Array.isArray(current) ? parseInt(lastKey, 10) : lastKey;

	return {
		parent: current,
		key: key,
		value: current[key],
	};
}

/**
 * Get the parent path from a path.
 * @param {string} path - Full path.
 * @returns {string} Parent path.
 */
function getParentPath(path) {
	// Remove the last segment
	const lastDot = path.lastIndexOf(".");
	const lastBracket = path.lastIndexOf("[");
	const lastIndex = Math.max(lastDot, lastBracket);

	if (lastIndex <= 0) return "$";
	return path.substring(0, lastIndex);
}

/**
 * Add an entry to a list or dictionary.
 * @param {string} parentPath - Path to the parent container.
 * @param {string|null} key - Key for dict (null for list append).
 * @param {any} value - Value to add.
 * @returns {{ success: boolean, error?: string }}
 */
function addEntry(parentPath, key, value) {
	const nav = navigateToPath(parentPath);
	if (!nav) {
		return { success: false, error: "Invalid path" };
	}

	const container = nav.value !== undefined ? nav.value : JsonViewerState.parsedData;

	if (Array.isArray(container)) {
		pushUndoState(`Add item to array at ${parentPath}`);
		container.push(value);
		return { success: true };
	} else if (typeof container === "object" && container !== null) {
		if (!key || key.trim() === "") {
			return { success: false, error: "Key is required for object entries" };
		}
		if (key in container) {
			return { success: false, error: `Key "${key}" already exists` };
		}
		pushUndoState(`Add key "${key}" at ${parentPath}`);
		container[key] = value;
		return { success: true };
	}

	return { success: false, error: "Target is not a container (array or object)" };
}

/**
 * Delete an entry from a list or dictionary.
 * @param {string} path - Path to the item to delete.
 * @returns {{ success: boolean, error?: string }}
 */
function deleteEntry(path) {
	const nav = navigateToPath(path);
	if (!nav || nav.parent === null) {
		return { success: false, error: "Cannot delete root or invalid path" };
	}

	const { parent, key } = nav;

	if (Array.isArray(parent)) {
		pushUndoState(`Delete item [${key}] from array`);
		parent.splice(key, 1);
		return { success: true };
	} else if (typeof parent === "object" && parent !== null) {
		pushUndoState(`Delete key "${key}"`);
		delete parent[key];
		return { success: true };
	}

	return { success: false, error: "Parent is not a container" };
}

/**
 * Parse user input as JSON value.
 * @param {string} input - User input string.
 * @returns {{ value: any, error?: string }}
 */
function parseInputValue(input) {
	const trimmed = input.trim();

	// Empty input -> empty string
	if (trimmed === "") {
		return { value: "" };
	}

	// Try to parse as JSON first
	try {
		const parsed = JSON.parse(trimmed);
		return { value: parsed };
	} catch {
		// Not valid JSON - treat as string
		return { value: trimmed };
	}
}

/**
 * Validate that the entire JSON structure is still valid.
 * @returns {{ valid: boolean, error?: string }}
 */
function validateJson() {
	try {
		JSON.stringify(JsonViewerState.parsedData);
		return { valid: true };
	} catch (e) {
		return { valid: false, error: e.message };
	}
}

/**
 * Rename a key in an object.
 * @param {string} path - Path to the item whose key should be renamed.
 * @param {string} newKey - The new key name.
 * @returns {{ success: boolean, error?: string }}
 */
function renameKey(path, newKey) {
	const nav = navigateToPath(path);
	if (!nav || nav.parent === null) {
		return { success: false, error: "Cannot rename root or invalid path" };
	}

	const { parent, key, value } = nav;

	// Can't rename array indices
	if (Array.isArray(parent)) {
		return { success: false, error: "Cannot rename array indices" };
	}

	if (typeof parent !== "object" || parent === null) {
		return { success: false, error: "Parent is not an object" };
	}

	// Check if new key is same as old
	if (newKey === key) {
		return { success: true }; // No change needed
	}

	// Check if new key already exists
	if (newKey in parent) {
		return { success: false, error: `Key "${newKey}" already exists` };
	}

	// Validate key is not empty
	if (!newKey || newKey.trim() === "") {
		return { success: false, error: "Key cannot be empty" };
	}

	pushUndoState(`Rename key "${key}" to "${newKey}"`);

	// Create new key with the value, then delete old key
	// This preserves the value reference
	parent[newKey] = value;
	delete parent[key];

	return { success: true };
}

/**
 * Update the value at a path.
 * @param {string} path - Path to the item to update.
 * @param {any} newValue - The new value.
 * @returns {{ success: boolean, error?: string }}
 */
function updateValue(path, newValue) {
	const nav = navigateToPath(path);
	if (!nav || nav.parent === null) {
		return { success: false, error: "Cannot update root or invalid path" };
	}

	const { parent, key } = nav;

	pushUndoState(`Update value at ${path}`);

	if (Array.isArray(parent)) {
		parent[key] = newValue;
	} else if (typeof parent === "object" && parent !== null) {
		parent[key] = newValue;
	} else {
		return { success: false, error: "Parent is not a container" };
	}

	return { success: true };
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.navigateToPath = navigateToPath;
	window.getParentPath = getParentPath;
	window.addEntry = addEntry;
	window.deleteEntry = deleteEntry;
	window.renameKey = renameKey;
	window.updateValue = updateValue;
	window.parseInputValue = parseInputValue;
	window.validateJson = validateJson;
}
