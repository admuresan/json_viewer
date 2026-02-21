// See architectural_instructions before making changes
/**
 * S3 Handler for JSON Viewer
 * Handles S3 modal functionality and file loading from AWS S3.
 */

// DOM element references (initialized on module load)
let s3Elements = null;

/**
 * Get S3 DOM elements (lazy initialization).
 */
function getS3Elements() {
	if (!s3Elements) {
		s3Elements = {
			modal: document.getElementById("s3-modal"),
			account: document.getElementById("s3-account"),
			bucket: document.getElementById("s3-bucket"),
			folder: document.getElementById("s3-folder"),
			listFilesBtn: document.getElementById("s3-list-files"),
			file: document.getElementById("s3-file"),
			error: document.getElementById("s3-error"),
			loading: document.getElementById("s3-loading"),
			loadBtn: document.getElementById("s3-load"),
			cancelBtn: document.getElementById("s3-cancel"),
			openBtn: document.getElementById("s3-btn"),
		};
	}
	return s3Elements;
}

/**
 * Show S3 error message.
 * @param {string} message - Error message.
 */
function showS3Error(message) {
	const els = getS3Elements();
	if (els.error) {
		els.error.textContent = message;
		els.error.classList.add("visible");
	}
}

/**
 * Hide S3 error message.
 */
function hideS3Error() {
	const els = getS3Elements();
	if (els.error) {
		els.error.classList.remove("visible");
	}
}

/**
 * Show/hide S3 loading state.
 * @param {boolean} show - Whether to show loading.
 */
function showS3Loading(show) {
	const els = getS3Elements();
	if (show) {
		if (els.loading) els.loading.classList.add("visible");
		if (els.loadBtn) els.loadBtn.disabled = true;
	} else {
		if (els.loading) els.loading.classList.remove("visible");
		if (els.loadBtn) els.loadBtn.disabled = false;
	}
}

/**
 * Load AWS accounts from the server.
 */
async function loadAwsAccounts() {
	const els = getS3Elements();
	try {
		const response = await fetch((window.APP_BASE_PATH || '') + "/api/aws-accounts");
		const data = await response.json();

		if (els.account) {
			els.account.innerHTML = "";

			if (data.accounts && data.accounts.length > 0) {
				data.accounts.forEach((account, index) => {
					const option = document.createElement("option");
					option.value = account.name;
					option.textContent = `${account.name} (${account.region})`;
					// Auto-select first account
					if (index === 0) {
						option.selected = true;
					}
					els.account.appendChild(option);
				});
			} else {
				els.account.innerHTML = '<option value="">No accounts configured</option>';
				showS3Error(data.message || "No AWS accounts configured");
			}
		}
	} catch (error) {
		showS3Error("Failed to load AWS accounts: " + error.message);
	}
}

/**
 * List JSON files in S3 folder.
 */
async function listS3Files() {
	const els = getS3Elements();
	hideS3Error();

	const account = els.account?.value;
	const bucket = els.bucket?.value.trim();
	const folder = els.folder?.value.trim();

	if (!account) {
		showS3Error("Please select an AWS account");
		return;
	}
	if (!bucket) {
		showS3Error("Please enter a bucket name");
		return;
	}

	if (els.listFilesBtn) els.listFilesBtn.disabled = true;
	if (els.file) {
		els.file.disabled = true;
		els.file.innerHTML = '<option value="">Loading files...</option>';
	}

	try {
		const response = await fetch((window.APP_BASE_PATH || '') + "/api/s3/list-files", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ account, bucket, folder }),
		});

		const data = await response.json();

		if (!response.ok) {
			showS3Error(data.error || "Failed to list files");
			if (els.file) els.file.innerHTML = '<option value="">Error loading files</option>';
			if (els.listFilesBtn) els.listFilesBtn.disabled = false;
			return;
		}

		if (data.success && data.files.length > 0) {
			if (els.file) {
				els.file.innerHTML = "";
				data.files.forEach((file, index) => {
					const option = document.createElement("option");
					option.value = file.key;
					const sizeKB = (file.size / 1024).toFixed(1);
					option.textContent = `${file.filename} (${sizeKB} KB)`;
					if (index === 0) option.selected = true;
					els.file.appendChild(option);
				});
				els.file.disabled = false;
			}
		} else {
			if (els.file) els.file.innerHTML = '<option value="">No JSON files found</option>';
		}

		if (els.listFilesBtn) els.listFilesBtn.disabled = false;
	} catch (error) {
		showS3Error("Failed to list files: " + error.message);
		if (els.file) els.file.innerHTML = '<option value="">Error loading files</option>';
		if (els.listFilesBtn) els.listFilesBtn.disabled = false;
	}
}

/**
 * Open S3 modal.
 */
function openS3Modal() {
	const els = getS3Elements();
	hideS3Error();
	showS3Loading(false);
	if (els.modal) els.modal.classList.add("visible");
	loadAwsAccounts();
}

/**
 * Close S3 modal.
 */
function closeS3Modal() {
	const els = getS3Elements();
	if (els.modal) els.modal.classList.remove("visible");
	hideS3Error();
	showS3Loading(false);
}

/**
 * Load file from S3.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 */
async function loadFromS3(parseAndRender) {
	const els = getS3Elements();
	hideS3Error();

	const account = els.account?.value;
	const bucket = els.bucket?.value.trim();
	const key = els.file?.value;

	if (!account) {
		showS3Error("Please select an AWS account");
		return;
	}
	if (!bucket) {
		showS3Error("Please enter a bucket name");
		return;
	}
	if (!key) {
		showS3Error("Please select a file");
		return;
	}

	showS3Loading(true);

	try {
		const response = await fetch((window.APP_BASE_PATH || '') + "/api/s3/download", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ account, bucket, key }),
		});

		const data = await response.json();

		if (!response.ok) {
			showS3Error(data.error || "Failed to download file");
			showS3Loading(false);
			return;
		}

		if (data.success) {
			closeS3Modal();

			const content = data.content;
			const size = data.size || content.length;
			JsonViewerState.currentFileSize = size;

			const fileNameEl = document.getElementById("file-name");
			const jsonInput = document.getElementById("json-input");

			const s3Path = `${data.bucket}/${data.key}`;
			if (fileNameEl) {
				fileNameEl.innerHTML = `<span style="color: #ff9800;">S3:</span> ${s3Path} <span class="file-size">(${formatFileSize(size)})</span>`;
			}

			if (size >= JSON_TREE_CONFIG.HUGE_FILE_THRESHOLD) {
				JsonViewerState.rawJsonString = content;
				if (jsonInput) {
					jsonInput.value = `[Large JSON from S3: ${formatFileSize(size)}]\n\nContent stored in memory to preserve performance.\nClick "Parse JSON" to re-render.`;
					jsonInput.classList.add("large-file-mode");
					jsonInput.disabled = true;
				}
			} else {
				JsonViewerState.rawJsonString = null;
				if (jsonInput) {
					jsonInput.value = content;
					jsonInput.classList.remove("large-file-mode");
					jsonInput.disabled = false;
				}
			}

			// Mark as S3 file for editor functionality
			if (typeof JsonEditorState !== "undefined") {
				JsonEditorState.isFileFromDisk = true; // Enables save button
				JsonEditorState.isS3File = true; // Indicates S3 save mechanism
				JsonEditorState.hasUnsavedChanges = false;
				if (typeof updateSaveChangesButton === "function") {
					updateSaveChangesButton();
				}
			}

			// Parse and render - include full S3 info for reload
			parseAndRender(content, size, {
				fileName: s3Path,
				isS3: true,
				s3Account: account,
				s3Bucket: bucket,
				s3Key: key,
			});

			if (data.warning) {
				console.warn("S3 load warning:", data.warning);
			}
		} else {
			showS3Error(data.error || "Failed to download file");
			showS3Loading(false);
		}
	} catch (error) {
		showS3Error("Failed to download file: " + error.message);
		showS3Loading(false);
	}
}

/**
 * Initialize S3 modal handlers.
 * @param {Function} parseAndRender - Function to parse and render JSON.
 */
function initS3Handlers(parseAndRender) {
	const els = getS3Elements();

	if (els.openBtn) {
		els.openBtn.addEventListener("click", openS3Modal);
	}

	if (els.cancelBtn) {
		els.cancelBtn.addEventListener("click", closeS3Modal);
	}

	if (els.loadBtn) {
		els.loadBtn.addEventListener("click", () => loadFromS3(parseAndRender));
	}

	if (els.listFilesBtn) {
		els.listFilesBtn.addEventListener("click", listS3Files);
	}

	// Load on Enter key in folder input
	if (els.folder) {
		els.folder.addEventListener("keydown", (e) => {
			if (e.key === "Enter") {
				listS3Files();
			}
		});
	}
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.showS3Error = showS3Error;
	window.hideS3Error = hideS3Error;
	window.showS3Loading = showS3Loading;
	window.loadAwsAccounts = loadAwsAccounts;
	window.listS3Files = listS3Files;
	window.openS3Modal = openS3Modal;
	window.closeS3Modal = closeS3Modal;
	window.loadFromS3 = loadFromS3;
	window.initS3Handlers = initS3Handlers;
}
