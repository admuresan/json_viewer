// See architectural_instructions before making changes
/**
 * Schema Formatter for JSON Viewer
 * Converts schema objects to z. (Zod) notation and TypeScript definitions.
 */

/**
 * Convert a schema to Zod notation.
 * @param {object} schemaResult - Result from generateSchema containing main and named schemas.
 * @param {string} rootName - Name for the root schema.
 * @returns {string} Zod schema definition.
 */
function formatAsZod(schemaResult, rootName = "Schema") {
	const lines = [];
	const { main, named } = schemaResult;

	// Generate named schemas first (dependencies)
	for (const [name, schema] of named) {
		lines.push(formatZodSchema(schema, name));
		lines.push("");
	}

	// Generate main schema
	if (main.type === "array") {
		if (main.items && main.items.fields) {
			const itemSchemaName = rootName + "Item";
			if (!named.has(itemSchemaName)) {
				lines.push(formatZodSchema(main.items, itemSchemaName));
				lines.push("");
			}
			lines.push(`const ${rootName} = z.array(${itemSchemaName});`);
		} else {
			lines.push(`const ${rootName} = z.array(${mapTypeToZod(main.items?.type || "unknown")});`);
		}
	} else if (main.type === "record") {
		// Dictionary/Record type - z.record(keyType, valueType)
		if (main.isArrayValue) {
			// Record with array values
			const valueSchemaName = main.valueSchemaName;
			if (valueSchemaName && named.has(valueSchemaName)) {
				lines.push(`const ${rootName} = z.record(z.string(), z.array(${valueSchemaName}));`);
			} else {
				const innerType = main.valueType?.replace("[]", "") || "unknown";
				lines.push(`const ${rootName} = z.record(z.string(), z.array(${mapTypeToZod(innerType)}));`);
			}
		} else if (main.isPrimitiveValue) {
			// Record with primitive values
			lines.push(`const ${rootName} = z.record(z.string(), ${mapTypeToZod(main.valueType)});`);
		} else if (main.valueSchema && main.valueSchema.fields) {
			const valueSchemaName = rootName + "Value";
			if (!named.has(valueSchemaName)) {
				lines.push(formatZodSchema(main.valueSchema, valueSchemaName));
				lines.push("");
			}
			lines.push(`const ${rootName} = z.record(z.string(), ${valueSchemaName});`);
		} else {
			lines.push(`const ${rootName} = z.record(z.string(), ${mapTypeToZod(main.valueSchema?.type || main.valueType || "unknown")});`);
		}
	} else if (main.type === "object" && main.fields) {
		lines.push(formatZodSchema(main, rootName));
	} else {
		lines.push(`const ${rootName} = ${mapTypeToZod(main.type)};`);
	}

	return lines.join("\n");
}

/**
 * Format a single schema object as Zod.
 * @param {object} schema - Schema object with fields.
 * @param {string} name - Name for the schema.
 * @returns {string} Zod schema definition.
 */
function formatZodSchema(schema, name) {
	// Handle record types (nested dictionaries)
	if (schema.type === "record") {
		if (schema.isArrayValue) {
			// Record with array values
			const valueSchemaName = schema.valueSchemaName;
			if (valueSchemaName) {
				return `const ${name} = z.record(z.string(), z.array(${valueSchemaName}));`;
			}
			const innerType = schema.valueType?.replace("[]", "") || "unknown";
			return `const ${name} = z.record(z.string(), z.array(${mapTypeToZod(innerType)}));`;
		} else if (schema.isPrimitiveValue) {
			// Record with primitive values
			return `const ${name} = z.record(z.string(), ${mapTypeToZod(schema.valueType)});`;
		} else {
			const valueSchemaName = schema.valueSchemaName || name + "Value";
			return `const ${name} = z.record(z.string(), ${valueSchemaName});`;
		}
	}

	if (!schema.fields) {
		return `const ${name} = ${mapTypeToZod(schema.type)};`;
	}

	const fieldLines = [];
	for (const [fieldName, fieldInfo] of Object.entries(schema.fields)) {
		let zodType;

		if (fieldInfo.enum) {
			// Enum type - use z.enum() for strings or z.union() for mixed
			const enumValues = fieldInfo.enum.values;
			if (fieldInfo.type === "string") {
				zodType = `z.enum([${enumValues.map((v) => `"${v}"`).join(", ")}])`;
			} else {
				zodType = `z.union([${enumValues.map((v) => `z.literal(${JSON.stringify(v)})`).join(", ")}])`;
			}
		} else if (fieldInfo.ref) {
			// Reference to another schema
			if (fieldInfo.type.endsWith("[]")) {
				zodType = `z.array(${fieldInfo.ref})`;
			} else {
				zodType = fieldInfo.ref;
			}
		} else {
			zodType = mapTypeToZod(fieldInfo.type);
		}

		// Handle nullable
		if (fieldInfo.nullable && !fieldInfo.type.includes("null")) {
			zodType = `${zodType}.nullable()`;
		}

		// Handle optional
		if (fieldInfo.optional) {
			zodType = `${zodType}.optional()`;
		}

		// Build comment
		const comments = [];
		if (fieldInfo.optional) comments.push("optional");
		if (fieldInfo.enum) comments.push(`enum: ${fieldInfo.enum.values.length} values`);
		const comment = comments.length > 0 ? ` // ${comments.join(", ")}` : "";

		fieldLines.push(`\t${fieldName}: ${zodType},${comment}`);
	}

	return `const ${name} = z.object({\n${fieldLines.join("\n")}\n});`;
}

/**
 * Map a type string to Zod type.
 * @param {string} typeStr - Type string.
 * @returns {string} Zod type expression.
 */
function mapTypeToZod(typeStr) {
	if (!typeStr) return "z.unknown()";

	// Handle array notation
	if (typeStr.endsWith("[]")) {
		const innerType = typeStr.slice(0, -2);
		return `z.array(${mapTypeToZod(innerType)})`;
	}

	// Handle union types
	if (typeStr.includes(" | ")) {
		const types = typeStr.split(" | ").map((t) => mapTypeToZod(t.trim()));
		return `z.union([${types.join(", ")}])`;
	}

	// Map primitive types
	const typeMap = {
		string: "z.string()",
		number: "z.number()",
		boolean: "z.boolean()",
		null: "z.null()",
		undefined: "z.undefined()",
		object: "z.object({})",
		array: "z.array(z.unknown())",
		unknown: "z.unknown()",
	};

	return typeMap[typeStr] || `z.unknown() /* ${typeStr} */`;
}

/**
 * Convert a schema to TypeScript type definition.
 * @param {object} schemaResult - Result from generateSchema containing main and named schemas.
 * @param {string} rootName - Name for the root type.
 * @returns {string} TypeScript type definition.
 */
function formatAsTypeScript(schemaResult, rootName = "Schema") {
	const lines = [];
	const { main, named } = schemaResult;

	// Generate named types first (dependencies)
	for (const [name, schema] of named) {
		lines.push(formatTypeScriptType(schema, name));
		lines.push("");
	}

	// Generate main type
	if (main.type === "array") {
		if (main.items && main.items.fields) {
			const itemTypeName = rootName + "Item";
			if (!named.has(itemTypeName)) {
				lines.push(formatTypeScriptType(main.items, itemTypeName));
				lines.push("");
			}
			lines.push(`type ${rootName} = ${itemTypeName}[];`);
		} else {
			lines.push(`type ${rootName} = ${mapTypeToTS(main.items?.type || "unknown")}[];`);
		}
	} else if (main.type === "record") {
		// Dictionary/Record type - Record<string, ValueType>
		if (main.isArrayValue) {
			// Record with array values
			const valueTypeName = main.valueSchemaName;
			if (valueTypeName && named.has(valueTypeName)) {
				lines.push(`type ${rootName} = Record<string, ${valueTypeName}[]>;`);
			} else {
				const innerType = main.valueType?.replace("[]", "") || "unknown";
				lines.push(`type ${rootName} = Record<string, ${mapTypeToTS(innerType)}[]>;`);
			}
		} else if (main.isPrimitiveValue) {
			// Record with primitive values
			lines.push(`type ${rootName} = Record<string, ${mapTypeToTS(main.valueType)}>;`);
		} else if (main.valueSchema && main.valueSchema.fields) {
			const valueTypeName = rootName + "Value";
			if (!named.has(valueTypeName)) {
				lines.push(formatTypeScriptType(main.valueSchema, valueTypeName));
				lines.push("");
			}
			lines.push(`type ${rootName} = Record<string, ${valueTypeName}>;`);
		} else {
			lines.push(`type ${rootName} = Record<string, ${mapTypeToTS(main.valueSchema?.type || main.valueType || "unknown")}>;`);
		}
	} else if (main.type === "object" && main.fields) {
		lines.push(formatTypeScriptType(main, rootName));
	} else {
		lines.push(`type ${rootName} = ${mapTypeToTS(main.type)};`);
	}

	return lines.join("\n");
}

/**
 * Format a single schema object as TypeScript interface.
 * @param {object} schema - Schema object with fields.
 * @param {string} name - Name for the interface.
 * @returns {string} TypeScript interface definition.
 */
function formatTypeScriptType(schema, name) {
	// Handle record types (nested dictionaries)
	if (schema.type === "record") {
		if (schema.isArrayValue) {
			// Record with array values
			const valueSchemaName = schema.valueSchemaName;
			if (valueSchemaName) {
				return `type ${name} = Record<string, ${valueSchemaName}[]>;`;
			}
			const innerType = schema.valueType?.replace("[]", "") || "unknown";
			return `type ${name} = Record<string, ${mapTypeToTS(innerType)}[]>;`;
		} else if (schema.isPrimitiveValue) {
			// Record with primitive values
			return `type ${name} = Record<string, ${mapTypeToTS(schema.valueType)}>;`;
		} else {
			const valueSchemaName = schema.valueSchemaName || name + "Value";
			return `type ${name} = Record<string, ${valueSchemaName}>;`;
		}
	}

	if (!schema.fields) {
		return `type ${name} = ${mapTypeToTS(schema.type)};`;
	}

	const fieldLines = [];
	for (const [fieldName, fieldInfo] of Object.entries(schema.fields)) {
		let tsType;

		if (fieldInfo.enum) {
			// Enum type - use literal union
			const enumValues = fieldInfo.enum.values;
			tsType = enumValues.map((v) => JSON.stringify(v)).join(" | ");
		} else if (fieldInfo.ref) {
			// Reference to another type
			if (fieldInfo.type.endsWith("[]")) {
				tsType = `${fieldInfo.ref}[]`;
			} else {
				tsType = fieldInfo.ref;
			}
		} else {
			tsType = mapTypeToTS(fieldInfo.type);
		}

		// Handle nullable
		if (fieldInfo.nullable && !fieldInfo.type.includes("null")) {
			tsType = `${tsType} | null`;
		}

		// Build comment
		const comments = [];
		if (fieldInfo.optional) comments.push("optional");
		if (fieldInfo.enum) comments.push(`enum: ${fieldInfo.enum.values.length} values`);
		const comment = comments.length > 0 ? ` // ${comments.join(", ")}` : "";

		const optionalMark = fieldInfo.optional ? "?" : "";
		fieldLines.push(`\t${fieldName}${optionalMark}: ${tsType};${comment}`);
	}

	return `interface ${name} {\n${fieldLines.join("\n")}\n}`;
}

/**
 * Map a type string to TypeScript type.
 * @param {string} typeStr - Type string.
 * @returns {string} TypeScript type.
 */
function mapTypeToTS(typeStr) {
	if (!typeStr) return "unknown";

	// Handle array notation
	if (typeStr.endsWith("[]")) {
		const innerType = typeStr.slice(0, -2);
		return `${mapTypeToTS(innerType)}[]`;
	}

	// Handle union types
	if (typeStr.includes(" | ")) {
		const types = typeStr.split(" | ").map((t) => mapTypeToTS(t.trim()));
		return types.join(" | ");
	}

	// Map primitive types
	const typeMap = {
		string: "string",
		number: "number",
		boolean: "boolean",
		null: "null",
		undefined: "undefined",
		object: "Record<string, unknown>",
		array: "unknown[]",
		unknown: "unknown",
	};

	return typeMap[typeStr] || typeStr;
}

// Export for use in other modules
if (typeof window !== "undefined") {
	window.formatAsZod = formatAsZod;
	window.formatAsTypeScript = formatAsTypeScript;
}
