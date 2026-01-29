// See architectural_instructions before making changes
/**
 * Tree Navigation for JSON Viewer
 * Handles navigation to paths and expanding nodes in the tree.
 */

/**
 * Navigate to a path in the JSON tree.
 * Handles pagination by dynamically injecting items that aren't rendered yet.
 * @param {string} pathString - JSONPath string.
 * @param {boolean} isString - Whether the target is a string value.
 */
async function navigateToTreePath(pathString, isString) {
	const segments = parsePathString(pathString);
	const treeContainer = document.querySelector(".json-tree");
	if (!treeContainer) return;

	let currentElement = treeContainer.firstElementChild;
	let currentData = JsonViewerState.parsedData;
	let currentPath = "$";

	for (let i = 0; i < segments.length; i++) {
		const segment = segments[i];

		if (!currentElement || !currentData) break;

		// Ensure this node is expanded
		const toggle = currentElement.querySelector(":scope > .json-tree-line .json-tree-toggle");
		const children = currentElement.querySelector(":scope > .json-tree-children");

		if (toggle && children && children.classList.contains("collapsed")) {
			toggle.click();
			await new Promise((r) => setTimeout(r, 100));
		}

		// Handle lazy loading
		if (children && children.dataset.needsLoad === "true") {
			if (toggle) toggle.click();
			await new Promise((r) => setTimeout(r, 150));
		}

		// Wait a bit for async rendering
		await new Promise((r) => setTimeout(r, 50));

		// Navigate to child
		const childNodes = currentElement.querySelectorAll(":scope > .json-tree-children > .json-tree-node");
		let found = false;
		let childElement = null;

		for (const childNode of childNodes) {
			const keyEl = childNode.querySelector(
				":scope > .json-tree-line .json-tree-key, :scope > .json-tree-line .json-tree-array-index"
			);
			if (keyEl) {
				let keyText = keyEl.textContent;
				if (keyText.startsWith('"') && keyText.endsWith('"')) {
					keyText = keyText.slice(1, -1);
				}
				if (keyText === segment || keyText === String(segment)) {
					childElement = childNode;
					found = true;
					break;
				}
			}
		}

		// If not found in rendered nodes, check if it exists in data and inject it
		if (!found && children) {
			const isArray = Array.isArray(currentData);
			const targetKey = isArray ? parseInt(segment, 10) : segment;
			const existsInData = isArray
				? targetKey >= 0 && targetKey < currentData.length
				: typeof currentData === "object" && currentData !== null && segment in currentData;

			if (existsInData) {
				// Item exists but isn't rendered - inject it dynamically
				childElement = await injectUnrenderedNode(children, currentData, targetKey, currentPath, isArray);
				found = !!childElement;
			}
		}

		if (found && childElement) {
			currentElement = childElement;
			if (Array.isArray(currentData)) {
				currentPath = `${currentPath}[${segment}]`;
				currentData = currentData[parseInt(segment, 10)];
			} else if (typeof currentData === "object") {
				currentPath = `${currentPath}.${segment}`;
				currentData = currentData[segment];
			}
		} else {
			console.warn(`Could not find segment "${segment}" at path "${currentPath}"`);
			break;
		}
	}

	// Scroll to and highlight the element
	if (currentElement) {
		const line = currentElement.querySelector(":scope > .json-tree-line");
		if (line) {
			line.scrollIntoView({ behavior: "smooth", block: "center" });

			line.style.background = "#3a3a0a";
			line.style.transition = "background 0.3s ease";
			setTimeout(() => {
				line.style.background = "";
				setTimeout(() => {
					line.style.transition = "";
				}, 300);
			}, 1500);
		}
	}
}

/**
 * Inject a node that isn't rendered yet due to pagination.
 * @param {HTMLElement} childrenContainer - The children container element.
 * @param {*} parentData - The parent data object/array.
 * @param {string|number} targetKey - The key or index to inject.
 * @param {string} parentPath - The path to the parent.
 * @param {boolean} isArray - Whether the parent is an array.
 * @returns {HTMLElement|null} The injected node element.
 */
async function injectUnrenderedNode(childrenContainer, parentData, targetKey, parentPath, isArray) {
	// Build the full path for tracking
	const fullPath = isArray ? `${parentPath}[${targetKey}]` : `${parentPath}.${targetKey}`;

	// Check if already rendered
	const existingNodes = childrenContainer.querySelectorAll(":scope > .json-tree-node");
	for (const node of existingNodes) {
		const keyEl = node.querySelector(
			":scope > .json-tree-line .json-tree-key, :scope > .json-tree-line .json-tree-array-index"
		);
		if (keyEl) {
			let keyText = keyEl.textContent;
			if (keyText.startsWith('"') && keyText.endsWith('"')) {
				keyText = keyText.slice(1, -1);
			}
			if (keyText === String(targetKey)) {
				return node;
			}
		}
	}

	// Get the renderer and create the new node
	const renderer = window.renderer;
	if (!renderer) {
		console.error("Renderer not available");
		return null;
	}

	const value = isArray ? parentData[targetKey] : parentData[targetKey];
	const depth = getElementDepth(childrenContainer);

	const newNode = renderer.renderNode(value, targetKey, false, depth, parentPath);
	newNode.dataset.injectedForNavigation = "true";

	// Track this injected path for restoration after re-renders
	if (JsonViewerState.injectedNavigationPaths) {
		JsonViewerState.injectedNavigationPaths.add(fullPath);
	}

	// Find insertion point - before load more button or closing bracket
	const loadMoreBtn = childrenContainer.querySelector(":scope > .load-more-btn");
	const addEntryBtn = childrenContainer.querySelector(":scope > .json-add-entry-btn");
	const closingLine = childrenContainer.querySelector(":scope > .json-tree-line:last-of-type");

	// Add a visual indicator that items were skipped
	if (isArray && typeof targetKey === "number") {
		const lastRenderedIdx = getLastRenderedArrayIndex(childrenContainer);
		if (targetKey > lastRenderedIdx + 1) {
			const skipIndicator = document.createElement("div");
			skipIndicator.className = "json-tree-skip-indicator";
			skipIndicator.innerHTML = `<span class="skip-text">... items ${lastRenderedIdx + 1} to ${targetKey - 1} not loaded ...</span>`;
			skipIndicator.style.cssText = `
				padding: 4px 20px;
				color: #858585;
				font-size: 11px;
				font-style: italic;
			`;

			if (loadMoreBtn) {
				childrenContainer.insertBefore(skipIndicator, loadMoreBtn);
			} else if (addEntryBtn) {
				childrenContainer.insertBefore(skipIndicator, addEntryBtn);
			} else if (closingLine) {
				childrenContainer.insertBefore(skipIndicator, closingLine);
			} else {
				childrenContainer.appendChild(skipIndicator);
			}
		}
	}

	// Insert the new node
	if (loadMoreBtn) {
		childrenContainer.insertBefore(newNode, loadMoreBtn);
	} else if (addEntryBtn) {
		childrenContainer.insertBefore(newNode, addEntryBtn);
	} else if (closingLine) {
		childrenContainer.insertBefore(newNode, closingLine);
	} else {
		childrenContainer.appendChild(newNode);
	}

	return newNode;
}

/**
 * Restore injected navigation nodes after a re-render.
 * This re-injects nodes that were previously loaded via search navigation.
 */
async function restoreInjectedNodes() {
	if (!JsonViewerState.injectedNavigationPaths || JsonViewerState.injectedNavigationPaths.size === 0) {
		return;
	}

	// Sort paths by depth so we process parent paths first
	const sortedPaths = Array.from(JsonViewerState.injectedNavigationPaths).sort((a, b) => {
		const depthA = (a.match(/\./g) || []).length + (a.match(/\[/g) || []).length;
		const depthB = (b.match(/\./g) || []).length + (b.match(/\[/g) || []).length;
		return depthA - depthB;
	});

	// Filter out paths that no longer exist in the data (e.g., deleted items)
	const validPaths = sortedPaths.filter((path) => {
		return pathExistsInData(path);
	});

	// Update the state with only valid paths
	JsonViewerState.injectedNavigationPaths = new Set(validPaths);

	// Re-inject each valid path
	for (const path of validPaths) {
		await navigateToTreePath(path, false);
		// Small delay between injections to let DOM settle
		await new Promise((r) => setTimeout(r, 50));
	}
}

/**
 * Check if a path exists in the current parsed data.
 * @param {string} pathString - The path to check.
 * @returns {boolean} True if the path exists.
 */
function pathExistsInData(pathString) {
	if (!JsonViewerState.parsedData) return false;
	if (pathString === "$") return true;

	const segments = parsePathString ? parsePathString(pathString) : [];
	let current = JsonViewerState.parsedData;

	for (const segment of segments) {
		if (Array.isArray(current)) {
			const idx = parseInt(segment, 10);
			if (isNaN(idx) || idx < 0 || idx >= current.length) return false;
			current = current[idx];
		} else if (typeof current === "object" && current !== null) {
			if (!(segment in current)) return false;
			current = current[segment];
		} else {
			return false;
		}
	}

	return true;
}

/**
 * Get the depth of an element in the tree.
 * @param {HTMLElement} element - The element.
 * @returns {number} The depth.
 */
function getElementDepth(element) {
	let depth = 0;
	let el = element;
	while (el) {
		if (el.classList && el.classList.contains("json-tree-node")) {
			depth++;
		}
		el = el.parentElement;
	}
	return depth;
}

/**
 * Get the last rendered array index in a children container.
 * @param {HTMLElement} childrenContainer - The container.
 * @returns {number} The last rendered index, or -1 if none.
 */
function getLastRenderedArrayIndex(childrenContainer) {
	const nodes = childrenContainer.querySelectorAll(":scope > .json-tree-node");
	let maxIndex = -1;

	for (const node of nodes) {
		const indexEl = node.querySelector(":scope > .json-tree-line .json-tree-array-index");
		if (indexEl) {
			const idx = parseInt(indexEl.textContent, 10);
			if (!isNaN(idx) && idx > maxIndex) {
				maxIndex = idx;
			}
		}
	}

	return maxIndex;
}

/**
 * Restore expanded nodes from saved state.
 */
function restoreExpandedNodes(retryCount = 0) {
	const savedPaths = getExpandedPaths();
	if (savedPaths.size === 0) return;

	const treeContainer = document.querySelector(".json-tree");
	if (!treeContainer || !treeContainer.firstElementChild) {
		if (retryCount < 10) {
			setTimeout(() => restoreExpandedNodes(retryCount + 1), 200);
		}
		return;
	}

	const sortedPaths = Array.from(savedPaths).sort((a, b) => {
		const depthA = (a.match(/\./g) || []).length + (a.match(/\[/g) || []).length;
		const depthB = (b.match(/\./g) || []).length + (b.match(/\[/g) || []).length;
		return depthA - depthB;
	});

	let index = 0;

	function processNextPath() {
		if (index >= sortedPaths.length) {
			JsonViewerState.expandedPaths = savedPaths;
			return;
		}

		expandNodeByPathDirect(sortedPaths[index]);
		index++;
		setTimeout(processNextPath, 100);
	}

	processNextPath();
}

/**
 * Direct expansion of a node by path.
 */
function expandNodeByPathDirect(pathString) {
	const segments = parsePathString(pathString);
	const treeContainer = document.querySelector(".json-tree");
	if (!treeContainer) return false;

	let currentElement = treeContainer.firstElementChild;
	if (!currentElement) return false;

	if (segments.length === 0) {
		return expandElement(currentElement);
	}

	for (let i = 0; i < segments.length; i++) {
		const segment = segments[i];

		expandElement(currentElement);

		const children = currentElement.querySelector(":scope > .json-tree-children");
		if (!children) return false;

		const childNodes = children.querySelectorAll(":scope > .json-tree-node");
		let found = false;

		for (const childNode of childNodes) {
			const keyEl = childNode.querySelector(
				":scope > .json-tree-line .json-tree-key, :scope > .json-tree-line .json-tree-array-index"
			);
			if (keyEl) {
				let keyText = keyEl.textContent.trim();
				if (keyText.startsWith('"') && keyText.endsWith('"')) {
					keyText = keyText.slice(1, -1);
				}
				if (keyText === segment || keyText === String(segment)) {
					currentElement = childNode;
					found = true;
					break;
				}
			}
		}

		if (!found) return false;
	}

	return expandElement(currentElement);
}

/**
 * Helper to expand a single element.
 */
function expandElement(element) {
	if (!element) return false;

	const toggle = element.querySelector(":scope > .json-tree-line .json-tree-toggle");
	const children = element.querySelector(":scope > .json-tree-children");

	if (!toggle || !children) return false;

	if (children.classList.contains("collapsed")) {
		const clickEvent = new MouseEvent("click", {
			bubbles: true,
			cancelable: true,
			view: window,
		});
		toggle.dispatchEvent(clickEvent);
	}
	return true;
}

/**
 * Initialize node toggle event listener.
 */
function initNodeToggleListener() {
	document.addEventListener("json-tree-node-toggle", (e) => {
		const { path, expanded } = e.detail;
		if (expanded) {
			JsonViewerState.expandedPaths.add(path);
		} else {
			JsonViewerState.expandedPaths.delete(path);
			for (const p of Array.from(JsonViewerState.expandedPaths)) {
				if (p.startsWith(path + ".") || p.startsWith(path + "[")) {
					JsonViewerState.expandedPaths.delete(p);
				}
			}
		}
		saveExpandedPaths(JsonViewerState.expandedPaths);
	});
}

/**
 * Restore injected nodes and expanded paths in the correct order.
 * First injects nodes that were navigated to via search, then expands all saved paths.
 * @param {Set<string>} injectedPaths - Set of paths that were injected via navigation.
 * @param {Set<string>} expandedPaths - Set of paths that should be expanded.
 */
async function restoreInjectedNodesAndExpand(injectedPaths, expandedPaths) {
	// Sort injected paths by depth (process parents first)
	const sortedInjected = Array.from(injectedPaths).sort((a, b) => {
		const depthA = (a.match(/\./g) || []).length + (a.match(/\[/g) || []).length;
		const depthB = (b.match(/\./g) || []).length + (b.match(/\[/g) || []).length;
		return depthA - depthB;
	});

	// Inject each node - this uses navigateToTreePath which expands parents as needed
	for (const path of sortedInjected) {
		if (pathExistsInData(path)) {
			await navigateToTreePath(path, false);
			await new Promise((r) => setTimeout(r, 50));
		}
	}

	// Now expand all saved expanded paths
	// Sort by depth to expand parents before children
	const sortedExpanded = Array.from(expandedPaths).sort((a, b) => {
		const depthA = (a.match(/\./g) || []).length + (a.match(/\[/g) || []).length;
		const depthB = (b.match(/\./g) || []).length + (b.match(/\[/g) || []).length;
		return depthA - depthB;
	});

	for (const path of sortedExpanded) {
		// Skip if path no longer exists (was deleted)
		if (!pathExistsInData(path)) continue;

		const treeContainer = document.querySelector(".json-tree");
		if (!treeContainer) continue;

		// Try to find the node by data-path attribute
		const targetNode = treeContainer.querySelector(`.json-tree-node[data-path="${CSS.escape(path)}"]`);
		if (targetNode) {
			const children = targetNode.querySelector(":scope > .json-tree-children");
			const toggle = targetNode.querySelector(":scope > .json-tree-line .json-tree-toggle");

			if (children && children.classList.contains("collapsed") && toggle) {
				toggle.click();
				await new Promise((r) => setTimeout(r, 30));
			}
		}
	}

	// Update the state
	JsonViewerState.expandedPaths = expandedPaths;
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.navigateToTreePath = navigateToTreePath;
	window.restoreExpandedNodes = restoreExpandedNodes;
	window.restoreInjectedNodes = restoreInjectedNodes;
	window.restoreInjectedNodesAndExpand = restoreInjectedNodesAndExpand;
	window.pathExistsInData = pathExistsInData;
	window.initNodeToggleListener = initNodeToggleListener;
}
