// See architectural_instructions before making changes
/**
 * JSON Tree Renderer for JSON Viewer
 * Core class that renders JSON data as an interactive tree.
 * Uses lazy-loading and chunked rendering for large files.
 */

/**
 * Lazy JSON Tree Renderer - only renders children when expanded.
 * Uses chunked rendering to prevent UI freezing on large files.
 */
class JsonTreeRenderer {
	constructor() {
		this.nodeIdCounter = 0;
		this.contextMenu = null;
		this.renderQueue = [];
		this.isRendering = false;

		// Mix in context menu functionality
		Object.assign(this, TreeContextMenuMixin);
		// Mix in children rendering functionality
		Object.assign(this, TreeChildrenMixin);

		this.setupContextMenu();
	}

	/**
	 * Render the entire tree from root data.
	 * @param {*} data - The JSON data to render.
	 * @param {string} rootPath - The root path (default "$").
	 * @returns {HTMLElement} The rendered tree container.
	 */
	renderTree(data, rootPath = "") {
		this.nodeIdCounter = 0;
		const container = document.createElement("div");
		container.className = "json-tree";
		container.appendChild(this.renderNode(data, null, true, 0, rootPath));
		return container;
	}

	/**
	 * Render a single node in the tree.
	 * @param {*} value - The value to render.
	 * @param {string|number|null} key - The key or index of this node.
	 * @param {boolean} isRoot - Whether this is the root node.
	 * @param {number} depth - Current depth in the tree.
	 * @param {string} parentPath - Path to the parent node.
	 * @returns {HTMLElement} The rendered node element.
	 */
	renderNode(value, key, isRoot = false, depth = 0, parentPath = "") {
		const nodeId = this.nodeIdCounter++;
		const node = document.createElement("div");
		node.className = "json-tree-node";
		node.dataset.nodeId = nodeId;

		// Build the path for this node
		let currentPath;
		if (isRoot) {
			currentPath = parentPath || "$";
		} else if (typeof key === "number") {
			currentPath = `${parentPath}[${key}]`;
		} else {
			currentPath = parentPath ? `${parentPath}.${key}` : key;
		}

		// Store the path on the node for easy lookup
		node.dataset.path = currentPath;

		const line = document.createElement("div");
		line.className = "json-tree-line";

		const lineContent = document.createElement("span");
		lineContent.className = "json-tree-line-content";

		const isObject = value !== null && typeof value === "object";
		const isArray = Array.isArray(value);
		const childCount = isObject ? Object.keys(value).length : 0;
		const isEmpty = childCount === 0;

		// Only expand root level by default
		const startExpanded = isRoot;

		// Toggle button for objects/arrays
		const toggle = document.createElement("span");
		toggle.className = "json-tree-toggle";

		if (isObject && !isEmpty) {
			toggle.classList.add(startExpanded ? "expanded" : "collapsed");

			node.dataset.hasChildren = "true";
			node.dataset.isArray = isArray ? "true" : "false";
			node.dataset.childCount = childCount;

			toggle.addEventListener("click", (e) => {
				e.stopPropagation();
				this.handleToggle(node, toggle, value, isArray, depth, currentPath);
			});
		} else {
			toggle.classList.add("empty");
		}

		lineContent.appendChild(toggle);

		// Key (if not root)
		if (key !== null) {
			const keySpan = document.createElement("span");
			if (typeof key === "number") {
				keySpan.className = "json-tree-array-index";
				keySpan.textContent = key;
			} else {
				keySpan.className = "json-tree-key";
				keySpan.textContent = `"${key}"`;
			}
			lineContent.appendChild(keySpan);

			const colon = document.createElement("span");
			colon.className = "json-tree-colon";
			colon.textContent = ":";
			lineContent.appendChild(colon);
		}

		if (isObject) {
			const openBracket = document.createElement("span");
			openBracket.className = "json-tree-bracket";
			openBracket.textContent = isArray ? "[" : "{";
			lineContent.appendChild(openBracket);

			if (isEmpty) {
				// For empty arrays/objects, still make them expandable to allow adding items
				const preview = document.createElement("span");
				preview.className = "json-tree-inline-preview";
				preview.textContent = " empty";
				lineContent.appendChild(preview);
			} else {
				const preview = document.createElement("span");
				preview.className = "json-tree-inline-preview";
				const countStr = isArray ? `${childCount} items` : `${childCount} keys`;
				const sizeChars = estimateJsonSize(value);
				const sizeStr = formatFileSize(sizeChars);
				const charStr = formatCharCount(sizeChars);
				preview.innerHTML = ` ${countStr}, <span class="json-tree-size-info">${charStr}, ${sizeStr}</span>`;
				lineContent.appendChild(preview);
			}

			line.appendChild(lineContent);
			node.appendChild(line);

			// Add context menu to line
			line.addEventListener("contextmenu", (e) => {
				this.showContextMenu(e, { key, value, path: currentPath });
			});

			// Create children container for both empty and non-empty objects/arrays
			// This allows adding items to empty containers
			const children = document.createElement("div");
			children.className = startExpanded ? "json-tree-children" : "json-tree-children collapsed";

			if (isEmpty) {
				// For empty containers, just add the closing bracket with Add button
				if (startExpanded) {
					this.addClosingBracket(children, isArray, currentPath);
				} else {
					children.dataset.needsLoad = "true";
					children.dataset.isEmpty = "true";
					node._lazyValue = value;
					node._lazyPath = currentPath;
				}
				// Add toggle for empty containers
				toggle.classList.remove("empty");
				toggle.classList.add(startExpanded ? "expanded" : "collapsed");
				toggle.addEventListener("click", (e) => {
					e.stopPropagation();
					this.handleToggle(node, toggle, value, isArray, depth, currentPath);
				});
			} else {
				if (startExpanded) {
					// Use async rendering for large root nodes
					if (childCount > JSON_TREE_CONFIG.LARGE_NODE_THRESHOLD) {
						this.renderChildrenAsync(children, value, isArray, depth + 1, currentPath);
					} else {
						this.renderChildrenSync(children, value, isArray, depth + 1, currentPath, 0);
					}
				} else {
					children.dataset.needsLoad = "true";
					node._lazyValue = value;
					node._lazyPath = currentPath;
				}
			}

			node.appendChild(children);
		} else {
			const valueSpan = document.createElement("span");

			if (value === null) {
				valueSpan.className = "json-tree-value-null";
				valueSpan.textContent = "null";
			} else if (typeof value === "string") {
				valueSpan.className = "json-tree-value-string";
				const maxLen = JSON_TREE_CONFIG.STRING_TRUNCATE_LENGTH;
				if (value.length > maxLen) {
					const truncated = value.substring(0, maxLen);
					valueSpan.textContent = `"${truncated}..."`;
					valueSpan.classList.add("json-tree-value-truncated");
					valueSpan.title = `Click to expand (${formatFileSize(value.length * 2)})`;
					valueSpan.dataset.fullValue = value;
					valueSpan.dataset.expanded = "false";
					valueSpan.addEventListener("click", (e) => {
						e.stopPropagation();
						const isExpanded = valueSpan.dataset.expanded === "true";
						if (isExpanded) {
							valueSpan.textContent = `"${truncated}..."`;
							valueSpan.dataset.expanded = "false";
							valueSpan.title = `Click to expand (${formatFileSize(value.length * 2)})`;
						} else {
							const displayValue =
								value.length > 10000
									? value.substring(0, 10000) +
										`\n\n... [${formatFileSize((value.length - 10000) * 2)} more]`
									: value;
							valueSpan.textContent = JSON.stringify(displayValue);
							valueSpan.dataset.expanded = "true";
							valueSpan.title = "Click to collapse";
						}
					});
				} else {
					valueSpan.textContent = JSON.stringify(value);
				}
			} else if (typeof value === "number") {
				valueSpan.className = "json-tree-value-number";
				valueSpan.textContent = String(value);
			} else if (typeof value === "boolean") {
				valueSpan.className = "json-tree-value-boolean";
				valueSpan.textContent = String(value);
			}

			lineContent.appendChild(valueSpan);
			line.appendChild(lineContent);
			node.appendChild(line);

			// Add context menu to line
			line.addEventListener("contextmenu", (e) => {
				this.showContextMenu(e, { key, value, path: currentPath });
			});
		}

		return node;
	}

	/**
	 * Handle toggle click to expand/collapse a node.
	 * @param {HTMLElement} node - The node element.
	 * @param {HTMLElement} toggle - The toggle button element.
	 * @param {*} value - The value of the node.
	 * @param {boolean} isArray - Whether the node is an array.
	 * @param {number} depth - Current depth.
	 * @param {string} currentPath - Path to this node.
	 */
	handleToggle(node, toggle, value, isArray, depth, currentPath) {
		const children = node.querySelector(".json-tree-children");

		if (!children) return;

		const isCollapsed = children.classList.contains("collapsed");

		if (isCollapsed) {
			if (children.dataset.needsLoad === "true") {
				delete children.dataset.needsLoad;
				const lazyPath = node._lazyPath || currentPath;
				const isEmpty = children.dataset.isEmpty === "true";

				if (isEmpty) {
					// For empty containers, just add the closing bracket with Add button
					delete children.dataset.isEmpty;
					this.addClosingBracket(children, isArray, lazyPath);
				} else {
					const childCount = isArray ? value.length : Object.keys(value).length;

					// Use async rendering for large nodes
					if (childCount > JSON_TREE_CONFIG.LARGE_NODE_THRESHOLD) {
						this.renderChildrenAsync(children, value, isArray, depth + 1, lazyPath);
					} else {
						this.renderChildrenSync(children, value, isArray, depth + 1, lazyPath, 0);
					}
				}
			}
			children.classList.remove("collapsed");
			toggle.classList.remove("collapsed");
			toggle.classList.add("expanded");

			// Dispatch expand event
			document.dispatchEvent(
				new CustomEvent("json-tree-node-toggle", {
					detail: { path: currentPath, expanded: true },
				})
			);
		} else {
			children.classList.add("collapsed");
			toggle.classList.remove("expanded");
			toggle.classList.add("collapsed");

			// Dispatch collapse event
			document.dispatchEvent(
				new CustomEvent("json-tree-node-toggle", {
					detail: { path: currentPath, expanded: false },
				})
			);
		}
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.JsonTreeRenderer = JsonTreeRenderer;
}
