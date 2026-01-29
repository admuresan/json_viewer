// See architectural_instructions before making changes
/**
 * Format Modal for JSON Viewer
 * Handles string formatting and syntax highlighting.
 */

/**
 * Show formatted string in modal.
 * @param {string} text - Text to display.
 * @param {string} lang - Language for syntax highlighting.
 */
function showFormattedString(text, lang) {
	const formatModal = document.getElementById("format-modal");
	const formatModalPre = document.getElementById("format-modal-pre");
	const formatModalLang = document.getElementById("format-modal-lang");
	const formatWrapBtn = document.getElementById("format-wrap-btn");

	if (!formatModal || !formatModalPre) return;

	const langNames = {
		plain: "Plain Text",
		json: "JSON",
		sql: "SQL",
		python: "Python",
		javascript: "JavaScript",
		markdown: "Markdown",
		xml: "XML / HTML",
		yaml: "YAML",
		csv: "CSV",
	};

	if (formatModalLang) formatModalLang.textContent = langNames[lang] || lang;

	let displayText = text;
	if (lang === "json") {
		try {
			const parsed = JSON.parse(text);
			displayText = JSON.stringify(parsed, null, 2);
		} catch (e) {
			// Not valid JSON, show as-is
		}
	}

	const highlighted = applySyntaxHighlighting(displayText, lang);
	formatModalPre.innerHTML = highlighted;
	formatModalPre.style.whiteSpace = JsonViewerState.wordWrapEnabled ? "pre-wrap" : "pre";
	if (formatWrapBtn) formatWrapBtn.textContent = JsonViewerState.wordWrapEnabled ? "No Wrap" : "Wrap";

	formatModal.classList.add("visible");
}

/**
 * Apply syntax highlighting based on language.
 * @param {string} text - Text to highlight.
 * @param {string} lang - Language.
 * @returns {string} Highlighted HTML.
 */
function applySyntaxHighlighting(text, lang) {
	let escaped = escapeHtml(text);

	switch (lang) {
		case "json":
			return highlightJSON(escaped);
		case "sql":
			return highlightSQL(escaped);
		case "python":
			return highlightPython(escaped);
		case "javascript":
			return highlightJavaScript(escaped);
		case "markdown":
			return highlightMarkdown(escaped);
		case "xml":
			return highlightXML(escaped);
		case "yaml":
			return highlightYAML(escaped);
		case "csv":
			return highlightCSV(escaped);
		default:
			return escaped;
	}
}

// Syntax highlighting functions
function highlightJSON(text) {
	return text
		.replace(/(&quot;[^&]*?&quot;)\s*:/g, '<span class="syntax-variable">$1</span>:')
		.replace(/:(\s*)(&quot;[^&]*?&quot;)/g, ':$1<span class="syntax-string">$2</span>')
		.replace(/:\s*(-?\d+\.?\d*)/g, ': <span class="syntax-number">$1</span>')
		.replace(/:\s*(true|false|null)\b/g, ': <span class="syntax-keyword">$1</span>')
		.replace(/([{}\[\]])/g, '<span class="syntax-punctuation">$1</span>');
}

function highlightSQL(text) {
	const keywords = [
		"SELECT",
		"FROM",
		"WHERE",
		"JOIN",
		"LEFT",
		"RIGHT",
		"INNER",
		"OUTER",
		"ON",
		"AND",
		"OR",
		"NOT",
		"IN",
		"IS",
		"NULL",
		"AS",
		"ORDER",
		"BY",
		"GROUP",
		"HAVING",
		"LIMIT",
		"OFFSET",
		"UNION",
		"INSERT",
		"UPDATE",
		"DELETE",
		"CREATE",
		"TABLE",
		"INDEX",
		"DROP",
		"ALTER",
		"SET",
		"VALUES",
		"INTO",
		"DISTINCT",
		"COUNT",
		"SUM",
		"AVG",
		"MAX",
		"MIN",
		"CASE",
		"WHEN",
		"THEN",
		"ELSE",
		"END",
		"LIKE",
		"BETWEEN",
	];

	let result = text;
	keywords.forEach((kw) => {
		const regex = new RegExp(`\\b(${kw})\\b`, "gi");
		result = result.replace(regex, '<span class="syntax-keyword">$1</span>');
	});

	result = result.replace(/&#39;([^&#39;]*)&#39;/g, '<span class="syntax-string">&#39;$1&#39;</span>');
	result = result.replace(/--.*$/gm, '<span class="syntax-comment">$&</span>');

	return result;
}

function highlightPython(text) {
	const keywords = [
		"def",
		"class",
		"if",
		"elif",
		"else",
		"for",
		"while",
		"try",
		"except",
		"finally",
		"with",
		"as",
		"import",
		"from",
		"return",
		"yield",
		"raise",
		"pass",
		"break",
		"continue",
		"lambda",
		"and",
		"or",
		"not",
		"in",
		"is",
		"None",
		"True",
		"False",
		"async",
		"await",
	];

	let result = text;
	keywords.forEach((kw) => {
		const regex = new RegExp(`\\b(${kw})\\b`, "g");
		result = result.replace(regex, '<span class="syntax-keyword">$1</span>');
	});

	result = result.replace(
		/(&#39;&#39;&#39;[\s\S]*?&#39;&#39;&#39;|&quot;&quot;&quot;[\s\S]*?&quot;&quot;&quot;)/g,
		'<span class="syntax-string">$1</span>'
	);
	result = result.replace(/(&quot;[^&quot;]*&quot;|&#39;[^&#39;]*&#39;)/g, '<span class="syntax-string">$1</span>');
	result = result.replace(/#.*$/gm, '<span class="syntax-comment">$&</span>');
	result = result.replace(/\bdef\s+(\w+)/g, 'def <span class="syntax-function">$1</span>');

	return result;
}

function highlightJavaScript(text) {
	const keywords = [
		"function",
		"const",
		"let",
		"var",
		"if",
		"else",
		"for",
		"while",
		"do",
		"switch",
		"case",
		"break",
		"continue",
		"return",
		"try",
		"catch",
		"finally",
		"throw",
		"new",
		"class",
		"extends",
		"import",
		"export",
		"default",
		"async",
		"await",
		"true",
		"false",
		"null",
		"undefined",
		"this",
		"typeof",
	];

	let result = text;
	keywords.forEach((kw) => {
		const regex = new RegExp(`\\b(${kw})\\b`, "g");
		result = result.replace(regex, '<span class="syntax-keyword">$1</span>');
	});

	result = result.replace(
		/(&quot;[^&quot;]*&quot;|&#39;[^&#39;]*&#39;|`[^`]*`)/g,
		'<span class="syntax-string">$1</span>'
	);
	result = result.replace(/\/\/.*$/gm, '<span class="syntax-comment">$&</span>');
	result = result.replace(/\/\*[\s\S]*?\*\//g, '<span class="syntax-comment">$&</span>');
	result = result.replace(/\bfunction\s+(\w+)/g, 'function <span class="syntax-function">$1</span>');

	return result;
}

function highlightMarkdown(text) {
	let result = text;
	result = result.replace(/^(#{1,6})\s+(.*)$/gm, '<span class="syntax-heading">$1 $2</span>');
	result = result.replace(/\*\*([^*]+)\*\*/g, '<span class="syntax-bold">**$1**</span>');
	result = result.replace(/\*([^*]+)\*/g, '<span class="syntax-italic">*$1*</span>');
	result = result.replace(/`([^`]+)`/g, '<span class="syntax-code">`$1`</span>');
	result = result.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<span class="syntax-link">[$1]($2)</span>');
	return result;
}

function highlightXML(text) {
	let result = text;
	result = result.replace(/&lt;(\/?[\w-]+)/g, '&lt;<span class="syntax-tag">$1</span>');
	result = result.replace(
		/([\w-]+)=(&quot;[^&]*?&quot;)/g,
		'<span class="syntax-attribute">$1</span>=<span class="syntax-string">$2</span>'
	);
	result = result.replace(/&lt;!--[\s\S]*?--&gt;/g, '<span class="syntax-comment">$&</span>');
	return result;
}

function highlightYAML(text) {
	let result = text;
	result = result.replace(/^(\s*[\w-]+):/gm, '<span class="syntax-variable">$1</span>:');
	result = result.replace(/:\s*(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, ': <span class="syntax-string">$1</span>');
	result = result.replace(/:\s*(true|false|null)\b/gi, ': <span class="syntax-keyword">$1</span>');
	result = result.replace(/:\s*(-?\d+\.?\d*)\b/g, ': <span class="syntax-number">$1</span>');
	result = result.replace(/#.*$/gm, '<span class="syntax-comment">$&</span>');
	return result;
}

function highlightCSV(text) {
	const lines = text.split("\n");
	if (lines.length === 0) return text;

	const headerLine = lines[0].replace(/([^,]+)/g, '<span class="syntax-variable">$1</span>');
	const dataLines = lines.slice(1).map((line) => line.replace(/([^,]+)/g, '<span class="syntax-string">$1</span>'));

	return [headerLine, ...dataLines].join("\n");
}

/**
 * Initialize format modal handlers.
 */
function initFormatModalHandlers() {
	const formatModal = document.getElementById("format-modal");
	const formatModalClose = document.getElementById("format-modal-close");
	const formatCopyBtn = document.getElementById("format-copy-btn");
	const formatWrapBtn = document.getElementById("format-wrap-btn");
	const formatModalPre = document.getElementById("format-modal-pre");

	// Listen for format string event
	document.addEventListener("json-tree-format-string", (e) => {
		const { value, lang } = e.detail;
		if (value && lang) {
			JsonViewerState.currentStringValue = value;
			showFormattedString(value, lang);
		}
	});

	if (formatModalClose) {
		formatModalClose.addEventListener("click", () => {
			if (formatModal) formatModal.classList.remove("visible");
		});
	}

	if (formatModal) {
		formatModal.addEventListener("click", (e) => {
			if (e.target === formatModal) {
				formatModal.classList.remove("visible");
			}
		});
	}

	if (formatCopyBtn) {
		formatCopyBtn.addEventListener("click", () => {
			if (JsonViewerState.currentStringValue) {
				navigator.clipboard.writeText(JsonViewerState.currentStringValue).then(() => {
					if (window.renderer) {
						window.renderer.showCopyNotification("Copied to clipboard");
					}
				});
			}
		});
	}

	if (formatWrapBtn && formatModalPre) {
		formatWrapBtn.addEventListener("click", () => {
			JsonViewerState.wordWrapEnabled = !JsonViewerState.wordWrapEnabled;
			formatModalPre.style.whiteSpace = JsonViewerState.wordWrapEnabled ? "pre-wrap" : "pre";
			formatWrapBtn.textContent = JsonViewerState.wordWrapEnabled ? "No Wrap" : "Wrap";
		});
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.showFormattedString = showFormattedString;
	window.initFormatModalHandlers = initFormatModalHandlers;
}
