// See architectural_instructions before making changes
/**
 * Search Results for JSON Viewer
 * Handles displaying search results and navigation.
 */

/**
 * Display search results.
 * @param {object} data - Search results data.
 */
function displaySearchResults(data) {
	const searchResultsList = document.getElementById("search-results-list");
	const searchResults = document.getElementById("search-results");
	const searchResultsCount = document.getElementById("search-results-count");

	if (!searchResultsList || !searchResults) return;

	searchResultsList.innerHTML = "";
	searchResults.classList.add("visible");

	if (data.results.length === 0) {
		if (searchResultsCount) searchResultsCount.textContent = "0 results";
		searchResultsList.innerHTML = '<div class="search-no-results">No matches found</div>';
		return;
	}

	const countText = data.truncated
		? `Showing ${data.results.length} of ${data.totalCount} results`
		: `${data.results.length} result${data.results.length !== 1 ? "s" : ""}`;
	if (searchResultsCount) searchResultsCount.textContent = countText;

	data.results.forEach((result) => {
		const item = document.createElement("div");
		item.className = "search-result-item";

		const pathEl = document.createElement("div");
		pathEl.className = "search-result-path";
		pathEl.textContent = result.path;

		const contextEl = document.createElement("div");
		contextEl.className = "search-result-context";

		const context = result.context;
		const matchStart = result.matchStart;
		const matchLength = result.matchLength;

		if (matchStart >= 0 && matchLength > 0) {
			const before = context.substring(0, matchStart);
			const match = context.substring(matchStart, matchStart + matchLength);
			const after = context.substring(matchStart + matchLength);
			contextEl.innerHTML =
				escapeHtml(before) + '<span class="highlight">' + escapeHtml(match) + "</span>" + escapeHtml(after);
		} else {
			contextEl.textContent = context;
		}

		item.appendChild(pathEl);
		item.appendChild(contextEl);

		item.addEventListener("click", () => {
			navigateToSearchResult(result.path, result.isString);
		});

		searchResultsList.appendChild(item);
	});
}

/**
 * Navigate to a search result path.
 * @param {string} path - The path to navigate to.
 * @param {boolean} isString - Whether the result is a string value.
 */
function navigateToSearchResult(path, isString) {
	// Use the navigation function from navigation.js
	if (typeof navigateToTreePath === "function") {
		navigateToTreePath(path, isString);
	} else {
		console.error("navigateToTreePath function not available");
	}
}

/**
 * Show search error.
 * @param {string} message - Error message.
 */
function showSearchError(message) {
	const searchResultsList = document.getElementById("search-results-list");
	const searchResults = document.getElementById("search-results");
	const searchResultsCount = document.getElementById("search-results-count");

	if (searchResultsList) {
		searchResultsList.innerHTML = `<div class="search-error">${escapeHtml(message)}</div>`;
	}
	if (searchResults) searchResults.classList.add("visible");
	if (searchResultsCount) searchResultsCount.textContent = "Error";
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.displaySearchResults = displaySearchResults;
	window.showSearchError = showSearchError;
	window.navigateToSearchResult = navigateToSearchResult;
}
