// See architectural_instructions before making changes
/**
 * Tree Utilities for JSON Viewer
 * Provides utility functions for file size formatting and JSON size estimation.
 */

/**
 * Format file size in human-readable format.
 * @param {number} bytes - Size in bytes.
 * @returns {string} Formatted size string.
 */
function formatFileSize(bytes) {
	if (bytes < 1024) return bytes + " B";
	if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
	return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

/**
 * Format character count in human-readable format.
 * @param {number} chars - Number of characters.
 * @returns {string} Formatted character count string.
 */
function formatCharCount(chars) {
	if (chars < 1000) return chars.toLocaleString() + " chars";
	if (chars < 1000000) return (chars / 1000).toFixed(1) + "K chars";
	return (chars / 1000000).toFixed(2) + "M chars";
}

/**
 * Calculate approximate size of a JSON value in bytes.
 * Uses sampling for large arrays/objects to avoid performance issues.
 * @param {*} value - JSON value to estimate.
 * @param {number} maxDepth - Maximum recursion depth.
 * @returns {number} Estimated size in bytes.
 */
function estimateJsonSize(value, maxDepth = 20) {
	if (maxDepth <= 0) return 100;

	if (value === null) return 4;
	if (typeof value === "boolean") return value ? 4 : 5;
	if (typeof value === "number") return String(value).length;
	if (typeof value === "string") return value.length + 2;

	if (Array.isArray(value)) {
		// For large arrays, estimate based on sample to avoid freeze
		if (value.length > 50) {
			const sampleSize = Math.min(20, value.length);
			let sampleTotal = 0;
			// Sample from beginning, middle, and end for better accuracy
			const indices = [];
			for (let i = 0; i < sampleSize; i++) {
				indices.push(Math.floor((i / sampleSize) * value.length));
			}
			for (const idx of indices) {
				sampleTotal += estimateJsonSize(value[idx], maxDepth - 1);
			}
			return 2 + (sampleTotal / sampleSize) * value.length + value.length;
		}
		let size = 2;
		for (let i = 0; i < value.length; i++) {
			size += estimateJsonSize(value[i], maxDepth - 1);
			if (i < value.length - 1) size += 1;
		}
		return size;
	}

	if (typeof value === "object") {
		const keys = Object.keys(value);
		// For large objects, estimate based on sample to avoid freeze
		if (keys.length > 50) {
			const sampleSize = Math.min(20, keys.length);
			let sampleTotal = 0;
			// Sample evenly distributed keys
			for (let i = 0; i < sampleSize; i++) {
				const idx = Math.floor((i / sampleSize) * keys.length);
				sampleTotal += keys[idx].length + 3 + estimateJsonSize(value[keys[idx]], maxDepth - 1);
			}
			return 2 + (sampleTotal / sampleSize) * keys.length;
		}
		let size = 2;
		for (let i = 0; i < keys.length; i++) {
			size += keys[i].length + 3;
			size += estimateJsonSize(value[keys[i]], maxDepth - 1);
			if (i < keys.length - 1) size += 1;
		}
		return size;
	}

	return 10;
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.formatFileSize = formatFileSize;
	window.formatCharCount = formatCharCount;
	window.estimateJsonSize = estimateJsonSize;
}
