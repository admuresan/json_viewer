// See architectural_instructions before making changes
/**
 * Schema Modal for JSON Viewer
 * Handles the UI for displaying generated schemas in Zod and TypeScript formats.
 */

// Modal state
const SchemaModalState = {
	currentData: null,
	currentDepth: 1,
	currentTab: "zod",
};

/**
 * Open the schema modal with generated schema.
 * @param {*} data - The data to generate schema from.
 * @param {string} name - Name for the root schema.
 */
function openSchemaModal(data, name = "Schema") {
	SchemaModalState.currentData = data;
	SchemaModalState.currentDepth = 1;

	const modal = document.getElementById("schema-modal");
	if (!modal) {
		console.error("Schema modal not found");
		return;
	}

	// Set the schema name
	const nameEl = document.getElementById("schema-name");
	if (nameEl) {
		nameEl.textContent = name;
	}

	// Reset depth input
	const depthInput = document.getElementById("schema-depth-input");
	if (depthInput) {
		depthInput.value = "1";
	}

	// Generate and display schema
	regenerateSchema();

	// Show modal
	modal.classList.add("visible");

	// Set default tab
	switchSchemaTab("zod");
}

/**
 * Close the schema modal.
 */
function closeSchemaModal() {
	const modal = document.getElementById("schema-modal");
	if (modal) {
		modal.classList.remove("visible");
	}
	SchemaModalState.currentData = null;
}

/**
 * Switch between Zod and TypeScript tabs.
 * @param {string} tabName - "zod" or "typescript".
 */
function switchSchemaTab(tabName) {
	SchemaModalState.currentTab = tabName;

	const zodTab = document.getElementById("schema-tab-zod");
	const tsTab = document.getElementById("schema-tab-typescript");
	const zodContent = document.getElementById("schema-content-zod");
	const tsContent = document.getElementById("schema-content-typescript");

	if (tabName === "zod") {
		zodTab?.classList.add("active");
		tsTab?.classList.remove("active");
		zodContent?.classList.add("active");
		tsContent?.classList.remove("active");
	} else {
		zodTab?.classList.remove("active");
		tsTab?.classList.add("active");
		zodContent?.classList.remove("active");
		tsContent?.classList.add("active");
	}
}

/**
 * Regenerate schema with current depth setting.
 */
function regenerateSchema() {
	const depthInput = document.getElementById("schema-depth-input");
	const depth = depthInput ? parseInt(depthInput.value, 10) || 1 : 1;
	SchemaModalState.currentDepth = Math.max(1, Math.min(10, depth));

	if (!SchemaModalState.currentData) {
		return;
	}

	try {
		const schemaResult = generateSchema(SchemaModalState.currentData, SchemaModalState.currentDepth);

		// Get the schema name
		const nameEl = document.getElementById("schema-name");
		const rootName = nameEl?.textContent || "Schema";

		// Format as Zod
		const zodOutput = formatAsZod(schemaResult, rootName);
		const zodPre = document.getElementById("schema-zod-pre");
		if (zodPre) {
			zodPre.textContent = zodOutput;
		}

		// Format as TypeScript
		const tsOutput = formatAsTypeScript(schemaResult, rootName);
		const tsPre = document.getElementById("schema-ts-pre");
		if (tsPre) {
			tsPre.textContent = tsOutput;
		}
	} catch (error) {
		console.error("Failed to generate schema:", error);
		const errorMsg = `Error generating schema: ${error.message}`;
		const zodPre = document.getElementById("schema-zod-pre");
		const tsPre = document.getElementById("schema-ts-pre");
		if (zodPre) zodPre.textContent = errorMsg;
		if (tsPre) tsPre.textContent = errorMsg;
	}
}

/**
 * Copy current schema to clipboard.
 */
function copySchemaToClipboard() {
	const contentId = SchemaModalState.currentTab === "zod" ? "schema-zod-pre" : "schema-ts-pre";
	const content = document.getElementById(contentId)?.textContent || "";

	navigator.clipboard
		.writeText(content)
		.then(() => {
			const copyBtn = document.getElementById("schema-copy-btn");
			if (copyBtn) {
				const originalText = copyBtn.textContent;
				copyBtn.textContent = "Copied!";
				setTimeout(() => {
					copyBtn.textContent = originalText;
				}, 1500);
			}
		})
		.catch((err) => {
			console.error("Failed to copy:", err);
		});
}

/**
 * Initialize schema modal event handlers.
 */
function initSchemaModal() {
	const closeBtn = document.getElementById("schema-modal-close");
	const closeFooterBtn = document.getElementById("schema-modal-close-btn");
	const zodTab = document.getElementById("schema-tab-zod");
	const tsTab = document.getElementById("schema-tab-typescript");
	const regenerateBtn = document.getElementById("schema-regenerate-btn");
	const copyBtn = document.getElementById("schema-copy-btn");
	const depthInput = document.getElementById("schema-depth-input");

	if (closeBtn) {
		closeBtn.addEventListener("click", closeSchemaModal);
	}

	if (closeFooterBtn) {
		closeFooterBtn.addEventListener("click", closeSchemaModal);
	}

	if (zodTab) {
		zodTab.addEventListener("click", () => switchSchemaTab("zod"));
	}

	if (tsTab) {
		tsTab.addEventListener("click", () => switchSchemaTab("typescript"));
	}

	if (regenerateBtn) {
		regenerateBtn.addEventListener("click", regenerateSchema);
	}

	if (copyBtn) {
		copyBtn.addEventListener("click", copySchemaToClipboard);
	}

	if (depthInput) {
		depthInput.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				regenerateSchema();
			}
		});
	}

	// Note: We intentionally do NOT close on overlay click
	// The modal should only close via the Close button
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.SchemaModalState = SchemaModalState;
	window.openSchemaModal = openSchemaModal;
	window.closeSchemaModal = closeSchemaModal;
	window.switchSchemaTab = switchSchemaTab;
	window.regenerateSchema = regenerateSchema;
	window.copySchemaToClipboard = copySchemaToClipboard;
	window.initSchemaModal = initSchemaModal;
}
