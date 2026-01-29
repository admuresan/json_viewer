// See architectural_instructions before making changes
/**
 * Tree Context Menu for JSON Viewer
 * Handles the right-click context menu for the JSON tree.
 */

/**
 * Mixin object for context menu functionality.
 * This is mixed into JsonTreeRenderer.
 */
const TreeContextMenuMixin = {
	/**
	 * Set up the context menu element and event handlers.
	 */
	setupContextMenu() {
		// Create context menu element if it doesn't exist
		if (!document.getElementById("json-tree-context-menu")) {
			const menu = document.createElement("div");
			menu.id = "json-tree-context-menu";
			menu.className = "json-tree-context-menu";
			menu.innerHTML = `
                <div class="context-menu-item" data-action="copy-value">Copy Value</div>
                <div class="context-menu-item" data-action="copy-key">Copy Key</div>
                <div class="context-menu-item" data-action="copy-path">Copy Path</div>
                <div class="context-menu-item context-menu-format-as" data-action="format-as" style="display: none;">
                    Format as <span style="float: right; color: #858585; font-size: 10px;">▶</span>
                    <div class="context-menu-submenu" style="
                        position: absolute;
                        left: 100%;
                        top: 0;
                        background: #2d2d2d;
                        border: 1px solid #454545;
                        border-radius: 4px;
                        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
                        min-width: 130px;
                        display: none;
                    ">
                        <div class="context-submenu-item" data-lang="plain">Plain Text</div>
                        <div class="context-submenu-item" data-lang="json">JSON</div>
                        <div class="context-submenu-item" data-lang="sql">SQL</div>
                        <div class="context-submenu-item" data-lang="python">Python</div>
                        <div class="context-submenu-item" data-lang="javascript">JavaScript</div>
                        <div class="context-submenu-item" data-lang="markdown">Markdown</div>
                        <div class="context-submenu-item" data-lang="xml">XML / HTML</div>
                        <div class="context-submenu-item" data-lang="yaml">YAML</div>
                        <div class="context-submenu-item" data-lang="csv">CSV</div>
                    </div>
                </div>
                <div class="context-menu-separator context-menu-schema-separator" style="display: none;"></div>
                <div class="context-menu-item context-menu-generate-schema" data-action="generate-schema" style="display: none;">Generate Schema</div>
                <div class="context-menu-separator context-menu-edit-separator" style="display: none;"></div>
                <div class="context-menu-item context-menu-edit-key" data-action="edit-key" style="display: none;">Edit Key</div>
                <div class="context-menu-item context-menu-edit-value" data-action="edit-value" style="display: none;">Edit Value</div>
                <div class="context-menu-separator context-menu-delete-separator" style="display: none;"></div>
                <div class="context-menu-item context-menu-delete" data-action="delete" style="display: none;">Delete</div>
            `;
			menu.style.cssText = `
                position: fixed;
                background: #2d2d2d;
                border: 1px solid #454545;
                border-radius: 4px;
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
                z-index: 10000;
                display: none;
                min-width: 140px;
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                font-size: 13px;
            `;
			document.body.appendChild(menu);
			this.contextMenu = menu;

			// Style context menu items
			const items = menu.querySelectorAll(".context-menu-item");
			items.forEach((item) => {
				item.style.cssText = `
                    padding: 8px 12px;
                    cursor: pointer;
                    color: #cccccc;
                    transition: background 0.15s ease;
                    position: relative;
                `;
				item.addEventListener("mouseenter", () => {
					item.style.background = "#3c3c3c";
					// Show submenu if it exists
					const submenu = item.querySelector(".context-menu-submenu");
					if (submenu) {
						submenu.style.display = "block";
					}
				});
				item.addEventListener("mouseleave", () => {
					item.style.background = "transparent";
					// Hide submenu if it exists
					const submenu = item.querySelector(".context-menu-submenu");
					if (submenu) {
						submenu.style.display = "none";
					}
				});
			});

			// Style submenu items
			const subItems = menu.querySelectorAll(".context-submenu-item");
			subItems.forEach((item) => {
				item.style.cssText = `
                    padding: 8px 12px;
                    cursor: pointer;
                    color: #cccccc;
                    transition: background 0.15s ease;
                `;
				item.addEventListener("mouseenter", () => {
					item.style.background = "#4a4a4a";
				});
				item.addEventListener("mouseleave", () => {
					item.style.background = "transparent";
				});
				item.addEventListener("click", (e) => {
					e.stopPropagation();
					const lang = item.dataset.lang;
					if (lang && this.contextMenuData && this.contextMenuData.expandedStringValue) {
						// Dispatch custom event for format handling
						const event = new CustomEvent("json-tree-format-string", {
							detail: {
								value: this.contextMenuData.expandedStringValue,
								lang: lang,
							},
						});
						document.dispatchEvent(event);
					}
					this.hideContextMenu();
				});
			});

			// Handle menu item clicks
			menu.addEventListener("click", (e) => {
				const action = e.target.dataset.action;
				if (action && action !== "format-as" && this.contextMenuData) {
					this.handleContextMenuAction(action);
				}
				if (!e.target.closest(".context-menu-submenu")) {
					this.hideContextMenu();
				}
			});

			// Hide menu on click outside
			document.addEventListener("click", () => this.hideContextMenu());
			document.addEventListener("contextmenu", (e) => {
				if (!e.target.closest(".json-tree-line")) {
					this.hideContextMenu();
				}
			});
		} else {
			this.contextMenu = document.getElementById("json-tree-context-menu");
		}
	},

	/**
	 * Show the context menu at the specified position.
	 * @param {MouseEvent} e - The right-click event.
	 * @param {object} data - Data about the clicked node.
	 */
	showContextMenu(e, data) {
		e.preventDefault();
		this.contextMenuData = data;

		const menu = this.contextMenu;

		// Check if we're right-clicking on an expanded string
		const formatAsItem = menu.querySelector(".context-menu-format-as");
		const stringEl = e.target.closest(".json-tree-value-string.json-tree-value-truncated");

		if (stringEl && stringEl.dataset.expanded === "true") {
			// Get the full string value
			let stringValue = stringEl.dataset.fullValue || "";
			// Try to unescape if it looks like JSON-encoded
			if (stringValue) {
				try {
					// Handle escaped quotes and newlines
					stringValue = JSON.parse('"' + stringValue.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"');
				} catch (err) {
					// Use as-is
				}
			}
			this.contextMenuData.expandedStringValue = stringValue;
			formatAsItem.style.display = "block";
		} else {
			this.contextMenuData.expandedStringValue = null;
			formatAsItem.style.display = "none";
		}

		// Check if edit mode is enabled
		const editModeEnabled = typeof JsonViewerState !== "undefined" && JsonViewerState.editModeEnabled;

		// Determine what can be edited (only if edit mode is enabled)
		const isRoot = data.path === "$";
		const hasKey = data.key !== null;
		const isPrimitive = data.value === null || typeof data.value !== "object";
		const isArrayItem = data.path && /\[\d+\]$/.test(data.path);

		// Can edit key if: edit mode enabled, not root, has a key, and is not an array item (array indices can't be renamed)
		const canEditKey = editModeEnabled && !isRoot && hasKey && !isArrayItem;
		// Can edit value if: edit mode enabled, not root and is a primitive value
		const canEditValue = editModeEnabled && !isRoot && isPrimitive;
		// Can delete if: edit mode enabled, path is not root ($) and we have a valid key
		const canDelete = editModeEnabled && data.path && data.path !== "$" && data.key !== null;

		// Show/hide edit options
		const editKeyItem = menu.querySelector(".context-menu-edit-key");
		const editValueItem = menu.querySelector(".context-menu-edit-value");
		const editSeparator = menu.querySelector(".context-menu-edit-separator");
		const showEditSection = canEditKey || canEditValue;

		if (editSeparator) {
			editSeparator.style.display = showEditSection ? "block" : "none";
		}
		if (editKeyItem) {
			editKeyItem.style.display = canEditKey ? "block" : "none";
		}
		if (editValueItem) {
			editValueItem.style.display = canEditValue ? "block" : "none";
		}

		// Show/hide delete option
		const deleteItem = menu.querySelector(".context-menu-delete");
		const deleteSeparator = menu.querySelector(".context-menu-delete-separator");
		if (deleteSeparator) {
			deleteSeparator.style.display = canDelete ? "block" : "none";
		}
		if (deleteItem) {
			deleteItem.style.display = canDelete ? "block" : "none";
		}

		// Show/hide generate schema option (only for arrays and objects)
		const isArrayOrObject =
			data.value !== null && typeof data.value === "object" && (Array.isArray(data.value) || Object.keys(data.value).length > 0);
		const schemaItem = menu.querySelector(".context-menu-generate-schema");
		const schemaSeparator = menu.querySelector(".context-menu-schema-separator");
		if (schemaSeparator) {
			schemaSeparator.style.display = isArrayOrObject ? "block" : "none";
		}
		if (schemaItem) {
			schemaItem.style.display = isArrayOrObject ? "block" : "none";
		}

		menu.style.display = "block";
		menu.style.left = e.clientX + "px";
		menu.style.top = e.clientY + "px";

		// Adjust position if menu goes off screen
		const rect = menu.getBoundingClientRect();
		if (rect.right > window.innerWidth) {
			menu.style.left = window.innerWidth - rect.width - 10 + "px";
		}
		if (rect.bottom > window.innerHeight) {
			menu.style.top = window.innerHeight - rect.height - 10 + "px";
		}
	},

	/**
	 * Hide the context menu.
	 */
	hideContextMenu() {
		if (this.contextMenu) {
			this.contextMenu.style.display = "none";
		}
		this.contextMenuData = null;
	},

	/**
	 * Handle context menu action.
	 * @param {string} action - The action to perform.
	 */
	handleContextMenuAction(action) {
		const data = this.contextMenuData;
		if (!data) return;

		// Handle delete action
		if (action === "delete") {
			if (typeof window.deleteEntry === "function") {
				const result = window.deleteEntry(data.path);
				if (result.success) {
					if (typeof window.rerenderTree === "function") {
						window.rerenderTree();
					}
					if (typeof window.showEditorNotification === "function") {
						window.showEditorNotification(`Deleted ${data.key !== null ? `"${data.key}"` : "item"}`);
					}
				} else {
					if (typeof window.showEditorNotification === "function") {
						window.showEditorNotification(result.error || "Delete failed", "error");
					}
				}
			}
			return;
		}

		// Handle edit key action
		if (action === "edit-key") {
			this.showEditDialog("key", data);
			return;
		}

		// Handle edit value action
		if (action === "edit-value") {
			this.showEditDialog("value", data);
			return;
		}

		// Handle generate schema action
		if (action === "generate-schema") {
			if (typeof window.openSchemaModal === "function") {
				// Generate a name from the key or path
				const schemaName = data.key ? toPascalCase(String(data.key)) : "Schema";
				window.openSchemaModal(data.value, schemaName);
			} else {
				console.error("Schema modal not initialized");
			}
			return;
		}

		let textToCopy = "";
		switch (action) {
			case "copy-value":
				if (typeof data.value === "object") {
					// For large objects, stringify in chunks or show warning
					try {
						textToCopy = JSON.stringify(data.value, null, 2);
					} catch (e) {
						textToCopy = "[Object too large to copy]";
					}
				} else if (typeof data.value === "string") {
					textToCopy = data.value;
				} else {
					textToCopy = String(data.value);
				}
				break;
			case "copy-key":
				textToCopy = String(data.key);
				break;
			case "copy-path":
				textToCopy = data.path;
				break;
		}

		navigator.clipboard.writeText(textToCopy).then(
			() => {
				this.showCopyNotification("Copied to clipboard");
			},
			() => {
				// Fallback for older browsers
				const textarea = document.createElement("textarea");
				textarea.value = textToCopy;
				textarea.style.position = "fixed";
				textarea.style.opacity = "0";
				document.body.appendChild(textarea);
				textarea.select();
				document.execCommand("copy");
				document.body.removeChild(textarea);
				this.showCopyNotification("Copied to clipboard");
			}
		);
	},

	/**
	 * Show an inline edit dialog for key or value.
	 * @param {string} type - "key" or "value".
	 * @param {object} data - The context menu data.
	 */
	showEditDialog(type, data) {
		// Remove any existing edit dialog
		const existingDialog = document.getElementById("json-edit-dialog");
		if (existingDialog) {
			existingDialog.remove();
		}

		const dialog = document.createElement("div");
		dialog.id = "json-edit-dialog";
		dialog.style.cssText = `
			position: fixed;
			top: 50%;
			left: 50%;
			transform: translate(-50%, -50%);
			background: #2d2d2d;
			border: 1px solid #454545;
			border-radius: 6px;
			box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
			z-index: 10002;
			padding: 16px;
			min-width: 350px;
			max-width: 500px;
			font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
		`;

		const isKey = type === "key";
		const currentValue = isKey ? String(data.key) : data.value;
		const displayValue = isKey
			? currentValue
			: typeof currentValue === "string"
				? currentValue
				: JSON.stringify(currentValue);

		dialog.innerHTML = `
			<div style="color: #cccccc; font-size: 14px; font-weight: 500; margin-bottom: 12px;">
				Edit ${isKey ? "Key" : "Value"}
			</div>
			<div style="color: #858585; font-size: 11px; margin-bottom: 8px;">
				Path: ${data.path}
			</div>
			<div style="margin-bottom: 12px;">
				${
					isKey
						? `
					<input type="text" id="json-edit-input" value="${escapeHtml(displayValue)}" style="
						width: 100%;
						box-sizing: border-box;
						padding: 8px 10px;
						background: #1e1e1e;
						border: 1px solid #454545;
						border-radius: 4px;
						color: #cccccc;
						font-size: 13px;
						font-family: 'Consolas', 'Monaco', monospace;
					">
				`
						: `
					<textarea id="json-edit-input" rows="4" style="
						width: 100%;
						box-sizing: border-box;
						padding: 8px 10px;
						background: #1e1e1e;
						border: 1px solid #454545;
						border-radius: 4px;
						color: #cccccc;
						font-size: 13px;
						font-family: 'Consolas', 'Monaco', monospace;
						resize: vertical;
					">${escapeHtml(displayValue)}</textarea>
					<div style="color: #858585; font-size: 10px; margin-top: 4px;">
						Enter JSON for objects/arrays, or plain text for strings
					</div>
				`
				}
			</div>
			<div id="json-edit-error" style="color: #f48771; font-size: 12px; margin-bottom: 8px; display: none;"></div>
			<div style="display: flex; justify-content: flex-end; gap: 8px;">
				<button id="json-edit-cancel" style="
					padding: 6px 14px;
					background: transparent;
					border: 1px solid #454545;
					border-radius: 4px;
					color: #cccccc;
					cursor: pointer;
					font-size: 12px;
				">Cancel</button>
				<button id="json-edit-save" style="
					padding: 6px 14px;
					background: #0e639c;
					border: none;
					border-radius: 4px;
					color: #ffffff;
					cursor: pointer;
					font-size: 12px;
				">Save</button>
			</div>
		`;

		document.body.appendChild(dialog);

		const input = dialog.querySelector("#json-edit-input");
		const errorEl = dialog.querySelector("#json-edit-error");
		const cancelBtn = dialog.querySelector("#json-edit-cancel");
		const saveBtn = dialog.querySelector("#json-edit-save");

		// Focus and select input
		input.focus();
		input.select();

		// Handle cancel
		const closeDialog = () => {
			dialog.remove();
		};

		cancelBtn.addEventListener("click", closeDialog);

		// Handle save
		const handleSave = () => {
			const newValue = input.value;

			if (isKey) {
				// Editing a key - rename it
				const trimmedKey = newValue.trim();
				if (!trimmedKey) {
					errorEl.textContent = "Key cannot be empty";
					errorEl.style.display = "block";
					return;
				}
				if (trimmedKey === String(data.key)) {
					// No change
					closeDialog();
					return;
				}
				if (typeof window.renameKey === "function") {
					const result = window.renameKey(data.path, trimmedKey);
					if (result.success) {
						closeDialog();
						if (typeof window.rerenderTree === "function") {
							window.rerenderTree();
						}
						if (typeof window.showEditorNotification === "function") {
							window.showEditorNotification(`Renamed key to "${trimmedKey}"`);
						}
					} else {
						errorEl.textContent = result.error || "Rename failed";
						errorEl.style.display = "block";
					}
				} else {
					errorEl.textContent = "Rename function not available";
					errorEl.style.display = "block";
				}
			} else {
				// Editing a value - update it
				let parsedValue;
				const trimmed = newValue.trim();

				// Try to parse as JSON first
				try {
					parsedValue = JSON.parse(trimmed);
				} catch {
					// Not valid JSON - treat as string
					parsedValue = newValue;
				}

				if (typeof window.updateValue === "function") {
					const result = window.updateValue(data.path, parsedValue);
					if (result.success) {
						closeDialog();
						if (typeof window.rerenderTree === "function") {
							window.rerenderTree();
						}
						if (typeof window.showEditorNotification === "function") {
							window.showEditorNotification("Value updated");
						}
					} else {
						errorEl.textContent = result.error || "Update failed";
						errorEl.style.display = "block";
					}
				} else {
					errorEl.textContent = "Update function not available";
					errorEl.style.display = "block";
				}
			}
		};

		saveBtn.addEventListener("click", handleSave);

		// Handle keyboard shortcuts
		input.addEventListener("keydown", (e) => {
			if (e.key === "Escape") {
				e.preventDefault();
				closeDialog();
			} else if (e.key === "Enter" && (isKey || e.ctrlKey)) {
				e.preventDefault();
				handleSave();
			}
		});

		// Close on click outside
		const handleClickOutside = (e) => {
			if (!dialog.contains(e.target)) {
				closeDialog();
				document.removeEventListener("mousedown", handleClickOutside);
			}
		};
		setTimeout(() => {
			document.addEventListener("mousedown", handleClickOutside);
		}, 0);
	},

	/**
	 * Show a copy notification.
	 * @param {string} message - The message to show.
	 */
	showCopyNotification(message) {
		const notification = document.createElement("div");
		notification.textContent = message;
		notification.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: #4ec9b0;
            color: #1e1e1e;
            padding: 10px 20px;
            border-radius: 4px;
            font-size: 13px;
            font-weight: 500;
            z-index: 10001;
            animation: fadeInOut 2s ease forwards;
        `;

		// Add animation keyframes if not already present
		if (!document.getElementById("copy-notification-styles")) {
			const style = document.createElement("style");
			style.id = "copy-notification-styles";
			style.textContent = `
                @keyframes fadeInOut {
                    0% { opacity: 0; transform: translateY(10px); }
                    15% { opacity: 1; transform: translateY(0); }
                    85% { opacity: 1; transform: translateY(0); }
                    100% { opacity: 0; transform: translateY(-10px); }
                }
            `;
			document.head.appendChild(style);
		}

		document.body.appendChild(notification);
		setTimeout(() => notification.remove(), 2000);
	},
};

// Export for use in other modules
if (typeof window !== "undefined") {
	window.TreeContextMenuMixin = TreeContextMenuMixin;
}
