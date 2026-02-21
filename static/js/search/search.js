// See architectural_instructions before making changes
/**
 * Search Module for JSON Viewer
 * Handles search functionality initialization and API calls.
 */

/**
 * Perform the search.
 */
async function performSearch() {
	const searchValueInput = document.getElementById("search-value-input");
	const searchBtn = document.getElementById("search-btn");
	const searchValue = searchValueInput?.value.trim();

	if (!JsonViewerState.parsedData) {
		showSearchError("No JSON data loaded. Please load or paste JSON first.");
		return;
	}

	if (!searchValue) {
		showSearchError("Please enter a search value.");
		return;
	}

	if (searchBtn) {
		searchBtn.disabled = true;
		searchBtn.textContent = "Searching...";
	}

	try {
		const response = await fetch((window.APP_BASE_PATH || '') + "/api/search", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				json: JsonViewerState.parsedData,
				path: JsonViewerState.currentPathSegments,
				value: searchValue,
			}),
		});

		const data = await response.json();

		if (!response.ok) {
			showSearchError(data.error || "Search failed");
			return;
		}

		displaySearchResults(data);
	} catch (error) {
		showSearchError("Search failed: " + error.message);
	} finally {
		if (searchBtn) {
			searchBtn.disabled = false;
			searchBtn.textContent = "Search";
		}
	}
}

/**
 * Save search state to session storage.
 */
function saveSearchState() {
	try {
		const searchValueInput = document.getElementById("search-value-input");
		const searchBar = document.getElementById("search-bar");

		sessionStorage.setItem(
			SESSION_KEYS.SEARCH,
			JSON.stringify({
				pathSegments: JsonViewerState.currentPathSegments,
				searchValue: searchValueInput?.value || "",
				isVisible: searchBar?.classList.contains("visible") || false,
			})
		);
	} catch (e) {
		// Session storage may not be available
	}
}

/**
 * Initialize search handlers.
 */
function initSearchHandlers() {
	const searchToggleBtn = document.getElementById("search-toggle-btn");
	const searchBar = document.getElementById("search-bar");
	const searchBtn = document.getElementById("search-btn");
	const searchValueInput = document.getElementById("search-value-input");
	const searchResultsClose = document.getElementById("search-results-close");
	const searchResults = document.getElementById("search-results");

	// Toggle search bar visibility
	if (searchToggleBtn && searchBar) {
		searchToggleBtn.addEventListener("click", () => {
			const isVisible = searchBar.classList.contains("visible");
			if (isVisible) {
				searchBar.classList.remove("visible");
				searchToggleBtn.classList.remove("active");
			} else {
				searchBar.classList.add("visible");
				searchToggleBtn.classList.add("active");
				if (JsonViewerState.parsedData) {
					initializePathSelector();
				}
			}
			saveSearchState();
		});
	}

	// Save search state when value changes
	if (searchValueInput) {
		searchValueInput.addEventListener("input", saveSearchState);
		searchValueInput.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				performSearch();
			}
		});
	}

	// Close search results
	if (searchResultsClose && searchResults) {
		searchResultsClose.addEventListener("click", () => {
			searchResults.classList.remove("visible");
		});
	}

	// Search button
	if (searchBtn) {
		searchBtn.addEventListener("click", performSearch);
	}

	// Close dropdown when clicking outside
	document.addEventListener("click", (e) => {
		if (JsonViewerState.activeDropdown && !JsonViewerState.activeDropdown.contains(e.target)) {
			hideDropdown(JsonViewerState.activeDropdown);
		}
	});
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.performSearch = performSearch;
	window.saveSearchState = saveSearchState;
	window.initSearchHandlers = initSearchHandlers;
}
