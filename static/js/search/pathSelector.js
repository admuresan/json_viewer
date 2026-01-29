// See architectural_instructions before making changes
/**
 * Path Selector for JSON Viewer
 * Handles the dropdown path selector for navigating JSON structure.
 */

/**
 * Initialize or reset the path selector.
 */
function initializePathSelector() {
	JsonViewerState.currentPathSegments = [];
	rebuildPathSelector();
}

/**
 * Rebuild the entire path selector UI.
 */
function rebuildPathSelector() {
	const pathSelector = document.getElementById("path-selector");
	if (!pathSelector) return;

	pathSelector.innerHTML = '<span class="path-separator">/</span>';

	// Add segments for each selected path part
	JsonViewerState.currentPathSegments.forEach((segment, index) => {
		const segmentEl = document.createElement("div");
		segmentEl.className = "path-segment";

		const segmentText = document.createElement("span");
		segmentText.className = "path-segment-text";
		segmentText.textContent = segment;
		segmentText.dataset.index = index;
		segmentText.addEventListener("click", () => {
			JsonViewerState.currentPathSegments = JsonViewerState.currentPathSegments.slice(0, index);
			rebuildPathSelector();
		});

		segmentEl.appendChild(segmentText);
		pathSelector.appendChild(segmentEl);

		const sep = document.createElement("span");
		sep.className = "path-separator";
		sep.textContent = "/";
		pathSelector.appendChild(sep);
	});

	// Check what's at the current path
	const currentValue = getValueAtPath(JsonViewerState.parsedData, JsonViewerState.currentPathSegments);

	// Only add dropdown if current value is an object or array
	if (currentValue !== null && typeof currentValue === "object") {
		const dropdownWrapper = createPathDropdown(JsonViewerState.currentPathSegments.length);
		pathSelector.appendChild(dropdownWrapper);
		populateDropdown(dropdownWrapper, currentValue, JsonViewerState.currentPathSegments.length);
	}
}

/**
 * Create a new dropdown element.
 * @param {number} index - Dropdown index.
 * @returns {HTMLElement} Dropdown wrapper element.
 */
function createPathDropdown(index) {
	const wrapper = document.createElement("div");
	wrapper.className = "path-dropdown-wrapper";
	wrapper.id = `path-dropdown-${index}`;

	const input = document.createElement("input");
	input.type = "text";
	input.className = "path-dropdown-input";
	input.placeholder = "Select...";
	input.autocomplete = "off";

	const arrow = document.createElement("span");
	arrow.className = "path-dropdown-arrow";
	arrow.textContent = "▼";

	const list = document.createElement("div");
	list.className = "path-dropdown-list";

	wrapper.appendChild(input);
	wrapper.appendChild(arrow);
	wrapper.appendChild(list);

	input.addEventListener("focus", () => showDropdown(wrapper));
	input.addEventListener("input", () => filterDropdown(wrapper, input.value));
	input.addEventListener("keydown", (e) => handleDropdownKeydown(e, wrapper));

	arrow.addEventListener("click", (e) => {
		e.stopPropagation();
		if (list.classList.contains("visible")) {
			hideDropdown(wrapper);
		} else {
			input.focus();
			showDropdown(wrapper);
		}
	});

	return wrapper;
}

/**
 * Populate dropdown with keys/indices.
 * @param {HTMLElement} wrapper - Dropdown wrapper.
 * @param {*} value - Value at current path.
 * @param {number} depth - Current depth.
 */
function populateDropdown(wrapper, value, depth) {
	const list = wrapper.querySelector(".path-dropdown-list");
	list.innerHTML = "";

	// Always add "go up" option
	const goUpItem = document.createElement("div");
	goUpItem.className = "path-dropdown-item go-up";
	goUpItem.textContent = "--";
	goUpItem.dataset.value = "--";
	goUpItem.addEventListener("click", () => selectDropdownItem(wrapper, "--", depth));
	list.appendChild(goUpItem);

	if (Array.isArray(value)) {
		for (let i = 0; i < value.length; i++) {
			const item = document.createElement("div");
			item.className = "path-dropdown-item";
			item.innerHTML = `<span class="item-index">[${i}]</span>`;
			item.dataset.value = String(i);
			item.dataset.displayText = String(i);
			item.addEventListener("click", () => selectDropdownItem(wrapper, String(i), depth));
			list.appendChild(item);
		}
	} else if (typeof value === "object" && value !== null) {
		const keys = Object.keys(value).sort();
		for (const key of keys) {
			const item = document.createElement("div");
			item.className = "path-dropdown-item";
			item.textContent = key;
			item.dataset.value = key;
			item.dataset.displayText = key;
			item.addEventListener("click", () => selectDropdownItem(wrapper, key, depth));
			list.appendChild(item);
		}
	}

	wrapper._allItems = Array.from(list.querySelectorAll(".path-dropdown-item"));
}

/**
 * Show dropdown list.
 * @param {HTMLElement} wrapper - Dropdown wrapper.
 */
function showDropdown(wrapper) {
	const list = wrapper.querySelector(".path-dropdown-list");
	list.classList.add("visible");
	JsonViewerState.activeDropdown = wrapper;

	const input = wrapper.querySelector(".path-dropdown-input");
	filterDropdown(wrapper, input.value);
}

/**
 * Hide dropdown list.
 * @param {HTMLElement} wrapper - Dropdown wrapper.
 */
function hideDropdown(wrapper) {
	const list = wrapper.querySelector(".path-dropdown-list");
	list.classList.remove("visible");
	if (JsonViewerState.activeDropdown === wrapper) {
		JsonViewerState.activeDropdown = null;
	}
}

/**
 * Filter dropdown items based on input.
 * @param {HTMLElement} wrapper - Dropdown wrapper.
 * @param {string} filterText - Filter text.
 */
function filterDropdown(wrapper, filterText) {
	const items = wrapper._allItems || [];
	const lowerFilter = filterText.toLowerCase();
	let firstVisible = null;

	items.forEach((item) => {
		const text = item.dataset.displayText || item.textContent;
		const matches = item.dataset.value === "--" || text.toLowerCase().includes(lowerFilter);
		item.style.display = matches ? "" : "none";
		if (matches && !firstVisible && item.dataset.value !== "--") {
			firstVisible = item;
		}
	});

	items.forEach((item) => item.classList.remove("highlighted"));
	if (firstVisible) {
		firstVisible.classList.add("highlighted");
	}
}

/**
 * Handle keyboard navigation in dropdown.
 * @param {KeyboardEvent} e - Keyboard event.
 * @param {HTMLElement} wrapper - Dropdown wrapper.
 */
function handleDropdownKeydown(e, wrapper) {
	const list = wrapper.querySelector(".path-dropdown-list");
	const visibleItems = Array.from(list.querySelectorAll(".path-dropdown-item")).filter(
		(item) => item.style.display !== "none"
	);
	const highlighted = list.querySelector(".path-dropdown-item.highlighted");
	let currentIndex = highlighted ? visibleItems.indexOf(highlighted) : -1;

	switch (e.key) {
		case "ArrowDown":
			e.preventDefault();
			if (!list.classList.contains("visible")) {
				showDropdown(wrapper);
			} else if (currentIndex < visibleItems.length - 1) {
				visibleItems.forEach((item) => item.classList.remove("highlighted"));
				visibleItems[currentIndex + 1].classList.add("highlighted");
				visibleItems[currentIndex + 1].scrollIntoView({ block: "nearest" });
			}
			break;

		case "ArrowUp":
			e.preventDefault();
			if (currentIndex > 0) {
				visibleItems.forEach((item) => item.classList.remove("highlighted"));
				visibleItems[currentIndex - 1].classList.add("highlighted");
				visibleItems[currentIndex - 1].scrollIntoView({ block: "nearest" });
			}
			break;

		case "Enter":
			e.preventDefault();
			if (highlighted) {
				highlighted.click();
			}
			break;

		case "Escape":
			e.preventDefault();
			hideDropdown(wrapper);
			break;
	}
}

/**
 * Select an item from the dropdown.
 * @param {HTMLElement} wrapper - Dropdown wrapper.
 * @param {string} value - Selected value.
 * @param {number} depth - Current depth.
 */
function selectDropdownItem(wrapper, value, depth) {
	hideDropdown(wrapper);

	if (value === "--") {
		if (JsonViewerState.currentPathSegments.length > 0) {
			JsonViewerState.currentPathSegments.pop();
		}
	} else {
		JsonViewerState.currentPathSegments = JsonViewerState.currentPathSegments.slice(0, depth);
		JsonViewerState.currentPathSegments.push(value);
	}

	rebuildPathSelector();
	saveSearchState();
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.initializePathSelector = initializePathSelector;
	window.rebuildPathSelector = rebuildPathSelector;
	window.createPathDropdown = createPathDropdown;
	window.showDropdown = showDropdown;
	window.hideDropdown = hideDropdown;
}
