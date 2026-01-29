// See architectural_instructions before making changes
/**
 * Schema Generator for JSON Viewer
 * Analyzes JSON data to generate common schemas with optional field detection.
 */

// Configuration for enum detection
const ENUM_CONFIG = {
	// Maximum number of unique values to consider as an enum
	MAX_ENUM_VALUES: 15,
	// Minimum percentage of non-null values required to consider as enum
	MIN_COVERAGE_PERCENT: 50,
	// Only consider strings for enum detection
	TYPES_FOR_ENUM: ["string", "number"],
};

/**
 * Infer the type of a value.
 * @param {*} value - The value to analyze.
 * @returns {string} The inferred type.
 */
function inferType(value) {
	if (value === null) return "null";
	if (Array.isArray(value)) return "array";
	return typeof value;
}

/**
 * Generate a schema from an array of items.
 * @param {Array} items - Array of items to analyze.
 * @param {number} depth - Current depth for nested schemas.
 * @param {number} maxDepth - Maximum depth to recurse.
 * @param {Map} namedSchemas - Map to store named schemas for references.
 * @param {string} baseName - Base name for generating schema names.
 * @returns {object} Schema object with fields and their properties.
 */
function generateSchemaFromArray(items, depth, maxDepth, namedSchemas, baseName = "Item") {
	if (!Array.isArray(items) || items.length === 0) {
		return { type: "array", items: { type: "unknown" } };
	}

	// Collect all unique types
	const types = new Set();
	const objectSchemas = [];

	for (const item of items) {
		const itemType = inferType(item);
		types.add(itemType);

		if (itemType === "object" && item !== null) {
			objectSchemas.push(item);
		}
	}

	// If we have objects, merge their schemas
	if (objectSchemas.length > 0) {
		const mergedSchema = mergeObjectSchemas(objectSchemas, depth, maxDepth, namedSchemas, baseName);
		// If not all items are objects, the schema itself becomes optional/mixed
		if (objectSchemas.length < items.length) {
			mergedSchema.mixedArray = true;
		}
		return { type: "array", items: mergedSchema };
	}

	// Mixed types or primitives
	const typeArray = Array.from(types);
	if (typeArray.length === 1) {
		return { type: "array", items: { type: typeArray[0] } };
	}
	return { type: "array", items: { type: typeArray.join(" | ") } };
}

/**
 * Generate a schema from an object's values (for dictionaries).
 * @param {object} obj - Object to analyze.
 * @param {number} depth - Current depth for nested schemas.
 * @param {number} maxDepth - Maximum depth to recurse.
 * @param {Map} namedSchemas - Map to store named schemas for references.
 * @param {string} baseName - Base name for generating schema names.
 * @returns {object} Schema object with fields and their properties.
 */
function generateSchemaFromObject(obj, depth, maxDepth, namedSchemas, baseName = "Schema") {
	if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
		return { type: inferType(obj) };
	}

	const fieldStats = {};
	const totalCount = 1; // Single object

	// Analyze each field
	for (const [key, value] of Object.entries(obj)) {
		const valueType = inferType(value);

		if (!fieldStats[key]) {
			fieldStats[key] = {
				types: new Set(),
				count: 0,
				values: [],
				uniqueValues: new Set(),
				hasNull: false,
			};
		}

		fieldStats[key].types.add(valueType);
		fieldStats[key].count++;
		fieldStats[key].values.push(value);

		// Track unique values for enum detection (only for primitives)
		if (value !== null && ENUM_CONFIG.TYPES_FOR_ENUM.includes(valueType)) {
			fieldStats[key].uniqueValues.add(value);
		}

		if (value === null) {
			fieldStats[key].hasNull = true;
		}
	}

	return buildSchemaFromStats(fieldStats, totalCount, depth, maxDepth, namedSchemas, baseName);
}

/**
 * Merge multiple object schemas into one common schema.
 * @param {Array} objects - Array of objects to merge.
 * @param {number} depth - Current depth for nested schemas.
 * @param {number} maxDepth - Maximum depth to recurse.
 * @param {Map} namedSchemas - Map to store named schemas for references.
 * @param {string} baseName - Base name for generating schema names.
 * @returns {object} Merged schema object.
 */
function mergeObjectSchemas(objects, depth, maxDepth, namedSchemas, baseName = "Schema") {
	const fieldStats = {};
	const totalCount = objects.length;

	for (const obj of objects) {
		if (!obj || typeof obj !== "object") continue;

		for (const [key, value] of Object.entries(obj)) {
			const valueType = inferType(value);

			if (!fieldStats[key]) {
				fieldStats[key] = {
					types: new Set(),
					count: 0,
					values: [],
					uniqueValues: new Set(),
					hasNull: false,
				};
			}

			fieldStats[key].types.add(valueType);
			fieldStats[key].count++;
			fieldStats[key].values.push(value);

			// Track unique values for enum detection (only for primitives)
			if (value !== null && ENUM_CONFIG.TYPES_FOR_ENUM.includes(valueType)) {
				fieldStats[key].uniqueValues.add(value);
			}

			if (value === null) {
				fieldStats[key].hasNull = true;
			}
		}
	}

	return buildSchemaFromStats(fieldStats, totalCount, depth, maxDepth, namedSchemas, baseName);
}

/**
 * Check if a field should be treated as an enum.
 * @param {object} stats - Field statistics.
 * @param {number} totalCount - Total number of objects.
 * @returns {object|null} Enum info or null if not an enum.
 */
function detectEnum(stats, totalCount) {
	if (!stats.uniqueValues || stats.uniqueValues.size === 0) {
		return null;
	}

	const uniqueCount = stats.uniqueValues.size;
	const nonNullCount = stats.count - (stats.hasNull ? 1 : 0);
	const coveragePercent = (nonNullCount / totalCount) * 100;

	// Check if this qualifies as an enum
	if (
		uniqueCount <= ENUM_CONFIG.MAX_ENUM_VALUES &&
		uniqueCount > 0 &&
		uniqueCount < nonNullCount && // Must have fewer unique values than total occurrences
		coveragePercent >= ENUM_CONFIG.MIN_COVERAGE_PERCENT
	) {
		return {
			isEnum: true,
			values: Array.from(stats.uniqueValues).sort(),
		};
	}

	return null;
}

/**
 * Build schema from collected field statistics.
 * @param {object} fieldStats - Statistics about each field.
 * @param {number} totalCount - Total number of objects analyzed.
 * @param {number} depth - Current depth for nested schemas.
 * @param {number} maxDepth - Maximum depth to recurse.
 * @param {Map} namedSchemas - Map to store named schemas for references.
 * @param {string} baseName - Base name for generating schema names.
 * @returns {object} Schema object.
 */
function buildSchemaFromStats(fieldStats, totalCount, depth, maxDepth, namedSchemas, baseName) {
	const schema = {
		type: "object",
		fields: {},
	};

	for (const [key, stats] of Object.entries(fieldStats)) {
		// A field is optional if it doesn't appear in all objects
		const isOptional = stats.count < totalCount;
		// A field is nullable if it explicitly has null values
		const isNullable = stats.hasNull;
		const types = Array.from(stats.types).filter((t) => t !== "null");

		let fieldType;
		let nestedSchema = null;
		let refName = null;
		let enumInfo = null;

		// Check for enum pattern
		if (types.length === 1 && ENUM_CONFIG.TYPES_FOR_ENUM.includes(types[0])) {
			enumInfo = detectEnum(stats, totalCount);
		}

		if (enumInfo) {
			// This is an enum
			fieldType = types[0]; // Base type (string or number)
		} else if (types.length === 1) {
			const primaryType = types[0];

			if (primaryType === "object" && depth < maxDepth) {
				// Generate nested schema
				const nestedObjects = stats.values.filter((v) => v !== null && typeof v === "object" && !Array.isArray(v));
				const childName = toPascalCase(key);

				if (nestedObjects.length > 0) {
					// Check if nested objects are dictionary-like (dynamic keys with consistent value structure)
					// Use the first non-null object as representative
					const representativeObj = nestedObjects[0];
					const dictInfo = isDictionaryLike(representativeObj);

					if (dictInfo && dictInfo.isDictionary) {
						// This is a Record<string, T> pattern
						const valueSchemaName = childName + "Value";

						if (dictInfo.valueType === "object") {
							// Merge all object values across all nested dictionaries
							const allNestedValues = nestedObjects.flatMap((obj) =>
								Object.values(obj).filter((v) => v !== null && typeof v === "object" && !Array.isArray(v))
							);
							if (allNestedValues.length > 0) {
								const valueSchema = mergeObjectSchemas(
									allNestedValues,
									depth + 1,
									maxDepth,
									namedSchemas,
									valueSchemaName
								);
								namedSchemas.set(valueSchemaName, valueSchema);
								nestedSchema = {
									type: "record",
									valueSchema: valueSchema,
									valueSchemaName: valueSchemaName,
								};
								refName = childName;
								namedSchemas.set(refName, nestedSchema);
								fieldType = refName;
							} else {
								fieldType = "Record<string, unknown>";
							}
						} else if (dictInfo.valueType === "array") {
							// Merge all array items across all nested dictionaries
							const allArrayItems = nestedObjects.flatMap((obj) => Object.values(obj).filter(Array.isArray).flat());
							if (allArrayItems.length > 0) {
								const arraySchema = generateSchemaFromArray(
									allArrayItems,
									depth + 1,
									maxDepth,
									namedSchemas,
									valueSchemaName
								);
								if (arraySchema.items && arraySchema.items.type === "object" && arraySchema.items.fields) {
									namedSchemas.set(valueSchemaName, arraySchema.items);
									nestedSchema = {
										type: "record",
										valueType: `${valueSchemaName}[]`,
										valueSchemaName: valueSchemaName,
										isArrayValue: true,
									};
								} else {
									nestedSchema = {
										type: "record",
										valueType: `${arraySchema.items?.type || "unknown"}[]`,
										isArrayValue: true,
									};
								}
								refName = childName;
								namedSchemas.set(refName, nestedSchema);
								fieldType = refName;
							} else {
								fieldType = "Record<string, unknown[]>";
							}
						} else if (dictInfo.valueType === "primitive") {
							// All values are same primitive type
							nestedSchema = {
								type: "record",
								valueType: dictInfo.primitiveType,
								isPrimitiveValue: true,
							};
							refName = childName;
							namedSchemas.set(refName, nestedSchema);
							fieldType = refName;
						} else {
							// Mixed types - use unknown
							fieldType = "Record<string, unknown>";
						}
					} else {
						nestedSchema = mergeObjectSchemas(nestedObjects, depth + 1, maxDepth, namedSchemas, childName);
						refName = childName;
						namedSchemas.set(refName, nestedSchema);
						fieldType = refName;
					}
				} else {
					fieldType = "object";
				}
			} else if (primaryType === "array" && depth < maxDepth) {
				// Generate nested array schema
				const allArrayItems = stats.values.filter(Array.isArray).flat();
				const childName = toPascalCase(key) + "Item";

				if (allArrayItems.length > 0) {
					const arraySchema = generateSchemaFromArray(allArrayItems, depth + 1, maxDepth, namedSchemas, childName);

					if (arraySchema.items && arraySchema.items.type === "object" && arraySchema.items.fields) {
						refName = childName;
						namedSchemas.set(refName, arraySchema.items);
						fieldType = `${refName}[]`;
					} else {
						fieldType = `${arraySchema.items?.type || "unknown"}[]`;
					}
				} else {
					fieldType = "unknown[]";
				}
			} else {
				fieldType = primaryType === "object" ? "object" : primaryType === "array" ? "array" : primaryType;
			}
		} else if (types.length > 1) {
			fieldType = types.join(" | ");
		} else {
			fieldType = "null";
		}

		schema.fields[key] = {
			type: fieldType,
			optional: isOptional,
			nullable: isNullable,
			ref: refName,
			enum: enumInfo,
		};
	}

	return schema;
}

/**
 * Convert string to PascalCase.
 * @param {string} str - String to convert.
 * @returns {string} PascalCase string.
 */
function toPascalCase(str) {
	// Handle numeric strings by prefixing with "Item"
	if (/^\d+$/.test(str)) {
		return `Item${str}`;
	}
	
	let result = str
		.replace(/[^a-zA-Z0-9]+(.)/g, (_, chr) => chr.toUpperCase())
		.replace(/^[a-z]/, (chr) => chr.toUpperCase())
		.replace(/[^a-zA-Z0-9]/g, "");
	
	// If result starts with a number, prefix with "Item"
	if (/^\d/.test(result)) {
		result = "Item" + result;
	}
	
	return result || "Schema";
}

/**
 * Check if a string looks like a UUID/GUID.
 * @param {string} str - String to check.
 * @returns {boolean} True if string looks like a UUID.
 */
function looksLikeUuid(str) {
	// UUID pattern: 8-4-4-4-12 hex chars
	return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
}

/**
 * Check if keys look like dynamic/generated identifiers.
 * @param {string[]} keys - Array of keys to check.
 * @returns {boolean} True if keys appear to be dynamic identifiers.
 */
function hasDynamicKeys(keys) {
	if (keys.length < 2) {
		return false;
	}

	// Check if all keys are numeric
	const allNumeric = keys.every((k) => /^\d+$/.test(k));
	if (allNumeric) {
		return true;
	}

	// Check if most keys look like UUIDs (allow 80%+ match)
	const uuidCount = keys.filter(looksLikeUuid).length;
	if (uuidCount / keys.length >= 0.8) {
		return true;
	}

	// Check if keys are long hex strings or other hash-like patterns
	const hashLikeCount = keys.filter((k) => /^[0-9a-f]{16,}$/i.test(k) || /^[A-Za-z0-9_-]{20,}$/.test(k)).length;
	if (hashLikeCount / keys.length >= 0.8) {
		return true;
	}

	return false;
}

/**
 * Check if an object looks like a dictionary/map (dynamic keys with consistent value types).
 * @param {object} obj - Object to check.
 * @returns {object|false} Object with { isDictionary: true, valueType: 'object'|'array'|'primitive' } or false.
 */
function isDictionaryLike(obj) {
	if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
		return false;
	}

	const keys = Object.keys(obj);
	if (keys.length === 0) {
		return false;
	}

	const values = Object.values(obj);

	// First check: do the keys look dynamic?
	const dynamicKeys = hasDynamicKeys(keys);

	// If keys don't look dynamic, check value structure overlap (original logic)
	if (!dynamicKeys) {
		if (values.length < 2) {
			return false;
		}

		const objectValues = values.filter((v) => v !== null && typeof v === "object" && !Array.isArray(v));
		if (objectValues.length !== values.length) {
			return false; // Not all values are objects
		}

		// Check if objects have overlapping keys (at least 50% overlap)
		const firstKeys = new Set(Object.keys(objectValues[0]));
		let totalOverlap = 0;

		for (let i = 1; i < Math.min(objectValues.length, 10); i++) {
			const currentKeys = Object.keys(objectValues[i]);
			const overlap = currentKeys.filter((k) => firstKeys.has(k)).length;
			totalOverlap += overlap / Math.max(firstKeys.size, currentKeys.length);
		}

		const avgOverlap = totalOverlap / Math.min(objectValues.length - 1, 9);
		if (avgOverlap <= 0.5) {
			return false;
		}
	}

	// Determine value type
	const objectValues = values.filter((v) => v !== null && typeof v === "object" && !Array.isArray(v));
	const arrayValues = values.filter(Array.isArray);
	const nullCount = values.filter((v) => v === null).length;
	const nonNullCount = values.length - nullCount;

	if (objectValues.length === nonNullCount && nonNullCount > 0) {
		return { isDictionary: true, valueType: "object" };
	}

	if (arrayValues.length === nonNullCount && nonNullCount > 0) {
		return { isDictionary: true, valueType: "array" };
	}

	// Check for consistent primitive types
	const primitiveTypes = new Set();
	for (const v of values) {
		if (v !== null && typeof v !== "object") {
			primitiveTypes.add(typeof v);
		}
	}

	if (primitiveTypes.size === 1 && dynamicKeys) {
		return { isDictionary: true, valueType: "primitive", primitiveType: Array.from(primitiveTypes)[0] };
	}

	// Mixed types but dynamic keys - still treat as dictionary
	if (dynamicKeys && nonNullCount > 0) {
		return { isDictionary: true, valueType: "mixed" };
	}

	return false;
}

/**
 * Main entry point: Generate schema from data.
 * @param {*} data - The data to analyze (array or object).
 * @param {number} maxDepth - Maximum depth to recurse (default 1).
 * @returns {object} Object containing main schema and named schemas.
 */
function generateSchema(data, maxDepth = 1) {
	const namedSchemas = new Map();
	let mainSchema;

	if (Array.isArray(data)) {
		// It's an array - merge all items into a common schema
		mainSchema = generateSchemaFromArray(data, 0, maxDepth, namedSchemas, "Item");
	} else if (typeof data === "object" && data !== null) {
		// Check if it's a dictionary-like object (map of similar objects)
		const dictInfo = isDictionaryLike(data);
		if (dictInfo && dictInfo.isDictionary) {
			const values = Object.values(data);

			if (dictInfo.valueType === "object") {
				// Merge all object values into a common schema
				const mergedItemSchema = mergeObjectSchemas(
					values.filter((v) => v !== null && typeof v === "object" && !Array.isArray(v)),
					0,
					maxDepth,
					namedSchemas,
					"Item"
				);
				mainSchema = {
					type: "record",
					valueSchema: mergedItemSchema,
				};
			} else if (dictInfo.valueType === "array") {
				// Merge all array items
				const allItems = values.filter(Array.isArray).flat();
				const arraySchema = generateSchemaFromArray(allItems, 0, maxDepth, namedSchemas, "Item");
				if (arraySchema.items && arraySchema.items.type === "object" && arraySchema.items.fields) {
					namedSchemas.set("Item", arraySchema.items);
					mainSchema = {
						type: "record",
						valueType: "Item[]",
						valueSchemaName: "Item",
						isArrayValue: true,
					};
				} else {
					mainSchema = {
						type: "record",
						valueType: `${arraySchema.items?.type || "unknown"}[]`,
						isArrayValue: true,
					};
				}
			} else if (dictInfo.valueType === "primitive") {
				mainSchema = {
					type: "record",
					valueType: dictInfo.primitiveType,
					isPrimitiveValue: true,
				};
			} else {
				mainSchema = {
					type: "record",
					valueType: "unknown",
				};
			}
		} else {
			// Regular object - analyze its structure with each field
			mainSchema = generateSchemaFromObject(data, 0, maxDepth, namedSchemas, "Root");
		}
	} else {
		mainSchema = { type: inferType(data) };
	}

	return {
		main: mainSchema,
		named: namedSchemas,
	};
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.generateSchema = generateSchema;
	window.toPascalCase = toPascalCase;
}
