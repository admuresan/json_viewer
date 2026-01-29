// See architectural_instructions before making changes
/**
 * Tree Children Rendering for JSON Viewer
 * Handles synchronous and asynchronous rendering of tree children.
 */

/**
 * Mixin object for children rendering functionality.
 * This is mixed into JsonTreeRenderer.
 */
const TreeChildrenMixin = {
	/**
	 * Synchronous rendering for small nodes.
	 * @param {HTMLElement} container - Container element for children.
	 * @param {*} value - The value to render children for.
	 * @param {boolean} isArray - Whether the value is an array.
	 * @param {number} depth - Current depth in the tree.
	 * @param {string} parentPath - Path to the parent node.
	 * @param {number} startIndex - Starting index for pagination.
	 */
	renderChildrenSync(container, value, isArray, depth, parentPath, startIndex = 0) {
		const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
		const pageSize = JSON_TREE_CONFIG.ARRAY_PAGE_SIZE;
		const endIndex = Math.min(startIndex + pageSize, entries.length);

		const chunk = entries.slice(startIndex, endIndex);

		chunk.forEach(([k, v]) => {
			container.appendChild(this.renderNode(v, k, false, depth, parentPath));
		});

		if (endIndex < entries.length) {
			this.addLoadMoreButton(container, value, isArray, depth, parentPath, endIndex, entries.length);
		} else {
			this.addClosingBracket(container, isArray, parentPath);
		}
	},

	/**
	 * Async rendering for large nodes - renders in chunks using requestAnimationFrame.
	 * @param {HTMLElement} container - Container element for children.
	 * @param {*} value - The value to render children for.
	 * @param {boolean} isArray - Whether the value is an array.
	 * @param {number} depth - Current depth in the tree.
	 * @param {string} parentPath - Path to the parent node.
	 * @param {number} startIndex - Starting index for pagination.
	 */
	renderChildrenAsync(container, value, isArray, depth, parentPath, startIndex = 0) {
		const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
		const pageSize = JSON_TREE_CONFIG.ARRAY_PAGE_SIZE;
		const endIndex = Math.min(startIndex + pageSize, entries.length);
		const chunkSize = JSON_TREE_CONFIG.RENDER_CHUNK_SIZE;

		// Show loading indicator for large expansions
		const loadingIndicator = document.createElement("div");
		loadingIndicator.className = "json-tree-loading";
		loadingIndicator.innerHTML = `
			<span class="json-tree-loading-spinner"></span>
			<span class="json-tree-loading-text">Loading ${endIndex - startIndex} items...</span>
		`;
		loadingIndicator.style.cssText = `
			padding: 8px 20px;
			color: #858585;
			font-size: 12px;
			display: flex;
			align-items: center;
			gap: 8px;
		`;
		container.appendChild(loadingIndicator);

		// Add spinner animation if not present
		if (!document.getElementById("json-tree-spinner-styles")) {
			const style = document.createElement("style");
			style.id = "json-tree-spinner-styles";
			style.textContent = `
				.json-tree-loading-spinner {
					width: 14px;
					height: 14px;
					border: 2px solid #3c3c3c;
					border-top-color: #0078d4;
					border-radius: 50%;
					animation: jsonTreeSpin 0.8s linear infinite;
				}
				@keyframes jsonTreeSpin {
					to { transform: rotate(360deg); }
				}
			`;
			document.head.appendChild(style);
		}

		const itemsToRender = entries.slice(startIndex, endIndex);
		let currentIndex = 0;
		const self = this;

		const renderChunk = () => {
			const chunkEnd = Math.min(currentIndex + chunkSize, itemsToRender.length);

			for (let i = currentIndex; i < chunkEnd; i++) {
				const [k, v] = itemsToRender[i];
				container.insertBefore(self.renderNode(v, k, false, depth, parentPath), loadingIndicator);
			}

			currentIndex = chunkEnd;

			// Update loading text
			const loadingText = loadingIndicator.querySelector(".json-tree-loading-text");
			if (loadingText) {
				loadingText.textContent = `Loading... ${currentIndex}/${itemsToRender.length}`;
			}

			if (currentIndex < itemsToRender.length) {
				// Continue rendering in next frame
				requestAnimationFrame(renderChunk);
			} else {
				// Done rendering this page
				loadingIndicator.remove();

				if (endIndex < entries.length) {
					self.addLoadMoreButton(container, value, isArray, depth, parentPath, endIndex, entries.length);
				} else {
					self.addClosingBracket(container, isArray, parentPath);
				}
			}
		};

		// Start rendering
		requestAnimationFrame(renderChunk);
	},

	/**
	 * Add "Load more" button for pagination, along with Add Entry button and closing bracket.
	 * @param {HTMLElement} container - Container element.
	 * @param {*} value - The value being rendered.
	 * @param {boolean} isArray - Whether the value is an array.
	 * @param {number} depth - Current depth.
	 * @param {string} parentPath - Path to parent.
	 * @param {number} nextIndex - Next index to load from.
	 * @param {number} totalLength - Total number of items.
	 */
	addLoadMoreButton(container, value, isArray, depth, parentPath, nextIndex, totalLength) {
		const remaining = totalLength - nextIndex;
		const pageSize = JSON_TREE_CONFIG.ARRAY_PAGE_SIZE;
		const self = this;

		const loadMoreBtn = document.createElement("button");
		loadMoreBtn.className = "load-more-btn";
		loadMoreBtn.textContent = `Load ${Math.min(pageSize, remaining)} more (${remaining} remaining)`;
		loadMoreBtn.addEventListener("click", (e) => {
			e.stopPropagation();

			// Remove load more button, add entry button, and closing bracket
			const addEntryBtn = container.querySelector(":scope > .json-add-entry-btn");
			const closingLine = container.querySelector(":scope > .json-tree-line:last-of-type");
			loadMoreBtn.remove();
			if (addEntryBtn) addEntryBtn.remove();
			if (closingLine) closingLine.remove();

			// Use async rendering for large pages
			if (remaining > JSON_TREE_CONFIG.LARGE_NODE_THRESHOLD) {
				self.renderChildrenAsync(container, value, isArray, depth, parentPath, nextIndex);
			} else {
				self.renderChildrenSync(container, value, isArray, depth, parentPath, nextIndex);
			}
		});
		container.appendChild(loadMoreBtn);

		// Also add the Add Entry button and closing bracket after Load More
		this.addClosingBracket(container, isArray, parentPath);
	},

	/**
	 * Add closing bracket at the end of children.
	 * @param {HTMLElement} container - Container element.
	 * @param {boolean} isArray - Whether the parent is an array.
	 * @param {string} parentPath - Path to parent node.
	 */
	addClosingBracket(container, isArray, parentPath = null) {
		// Check if edit mode is enabled
		const editModeEnabled = typeof JsonViewerState !== "undefined" && JsonViewerState.editModeEnabled;

		// Add "Add Entry" button before closing bracket (only if edit mode is enabled)
		if (editModeEnabled && parentPath && typeof window.createEditBox === "function") {
			const addEntryBtn = document.createElement("button");
			addEntryBtn.className = "json-add-entry-btn";
			addEntryBtn.dataset.parentPath = parentPath;
			addEntryBtn.dataset.isArray = isArray ? "true" : "false";
			addEntryBtn.innerHTML = `
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
				Add ${isArray ? "Item" : "Entry"}
			`;

			addEntryBtn.addEventListener("click", (e) => {
				e.stopPropagation();

				// Check if edit box already exists
				if (
					window.JsonEditorState &&
					window.JsonEditorState.activeEditBoxes.has(parentPath) &&
					container.querySelector(".json-edit-box")
				) {
					// Focus the existing edit box
					const existing = container.querySelector(".json-edit-box");
					const firstInput = existing.querySelector("input, textarea");
					if (firstInput) firstInput.focus();
					return;
				}

				// Hide the button
				addEntryBtn.style.display = "none";

				// Find closing bracket line first (must be direct child)
				const closingLine = container.querySelector(":scope > .json-tree-line:last-of-type");

				// Create edit box (but don't let it auto-append)
				const editBox = document.createElement("div");
				editBox.className = "json-edit-box";
				editBox.dataset.parentPath = parentPath;

				// Build edit box content based on array or object
				if (isArray) {
					editBox.innerHTML = `
						<div class="json-edit-box-content">
							<div class="json-edit-box-row">
								<label class="json-edit-label">Value:</label>
								<textarea class="json-edit-input json-edit-value" placeholder='Enter value (JSON or text)...'></textarea>
							</div>
						</div>
						<div class="json-edit-box-actions">
							<button class="json-edit-btn json-edit-save" title="Save (Ctrl+Enter)">✓</button>
							<button class="json-edit-btn json-edit-discard" title="Discard (Escape)">✕</button>
						</div>
						<div class="json-edit-error" style="display: none;"></div>
					`;
				} else {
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
							<button class="json-edit-btn json-edit-save" title="Save (Ctrl+Enter)">✓</button>
							<button class="json-edit-btn json-edit-discard" title="Discard (Escape)">✕</button>
						</div>
						<div class="json-edit-error" style="display: none;"></div>
					`;
				}

				const keyInput = editBox.querySelector(".json-edit-key");
				const valueInput = editBox.querySelector(".json-edit-value");
				const errorEl = editBox.querySelector(".json-edit-error");
				const saveBtn = editBox.querySelector(".json-edit-save");
				const discardBtn = editBox.querySelector(".json-edit-discard");

				// Handle save
				const handleSave = () => {
					const key = keyInput ? keyInput.value.trim() : null;
					const valueText = valueInput.value;
					const parsed = window.parseInputValue ? window.parseInputValue(valueText) : { value: valueText };

					if (parsed.error) {
						errorEl.textContent = parsed.error;
						errorEl.style.display = "block";
						return;
					}

					if (!isArray && (!key || key === "")) {
						errorEl.textContent = "Key is required";
						errorEl.style.display = "block";
						return;
					}

					const result = window.addEntry
						? window.addEntry(parentPath, key, parsed.value)
						: { success: false, error: "addEntry not available" };
					if (!result.success) {
						errorEl.textContent = result.error;
						errorEl.style.display = "block";
						return;
					}

					// Success - re-render
					editBox.remove();
					if (window.rerenderTree) window.rerenderTree();
				};

				// Handle discard
				const handleDiscard = () => {
					editBox.remove();
					addEntryBtn.style.display = "inline-flex";
				};

				saveBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					handleSave();
				});

				discardBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					handleDiscard();
				});

				editBox.addEventListener("keydown", (ev) => {
					if (ev.key === "Escape") {
						ev.preventDefault();
						ev.stopPropagation();
						handleDiscard();
					} else if (ev.key === "Enter" && ev.ctrlKey) {
						ev.preventDefault();
						ev.stopPropagation();
						handleSave();
					}
				});

				editBox.addEventListener("click", (ev) => ev.stopPropagation());

				// Insert before closing bracket if found, otherwise just append
				if (closingLine && closingLine.parentNode === container) {
					container.insertBefore(editBox, closingLine);
				} else {
					container.appendChild(editBox);
				}

				// Focus first input
				const firstInput = editBox.querySelector("input, textarea");
				if (firstInput) firstInput.focus();
			});

			container.appendChild(addEntryBtn);
		}

		const closingLine = document.createElement("div");
		closingLine.className = "json-tree-line";
		const closingContent = document.createElement("span");
		closingContent.className = "json-tree-line-content";
		const emptyToggle = document.createElement("span");
		emptyToggle.className = "json-tree-toggle empty";
		closingContent.appendChild(emptyToggle);
		const closeBracket = document.createElement("span");
		closeBracket.className = "json-tree-bracket";
		closeBracket.textContent = isArray ? "]" : "}";
		closingContent.appendChild(closeBracket);
		closingLine.appendChild(closingContent);
		container.appendChild(closingLine);
	},
};

// Export for use in other modules
if (typeof window !== "undefined") {
	window.TreeChildrenMixin = TreeChildrenMixin;
}
