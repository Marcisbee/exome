import {
	type Exome,
	exomeId,
	exomeName,
	runMiddleware,
	updateAll,
} from "exome";

type SerializedExome = {
	$$exome_id: string;
	[key: string]: any;
};

const loadableExomes = new Map<string, typeof Exome>();
const unsafeStateKeys = new Set(["__proto__", "prototype", "constructor"]);

const hasOwn = (value: object, key: string): boolean =>
	Object.prototype.hasOwnProperty.call(value, key);

const isSerializedExome = (value: any): value is SerializedExome =>
	value !== null &&
	typeof value === "object" &&
	!Array.isArray(value) &&
	hasOwn(value, "$$exome_id");

const validateStateGraph = (value: any): void => {
	if (!value || typeof value !== "object") {
		return;
	}

	for (const key of Object.keys(value)) {
		if (unsafeStateKeys.has(key)) {
			throw new Error(
				`State cannot be loaded! "${key}" is not a loadable state property.`,
			);
		}

		validateStateGraph(value[key]);
	}
};

const getLoadableFields = (instance: Exome): Set<string> => {
	const fields = new Set<string>();

	for (const key of Object.keys(instance)) {
		const descriptor = Object.getOwnPropertyDescriptor(instance, key);

		if (
			descriptor &&
			"value" in descriptor &&
			descriptor.writable &&
			typeof descriptor.value !== "function"
		) {
			fields.add(key);
		}
	}

	return fields;
};

const validateStateFields = (
	instance: Exome,
	state: SerializedExome,
	name: string,
): void => {
	const fields = getLoadableFields(instance);

	for (const key of Object.keys(state)) {
		if (key !== "$$exome_id" && !fields.has(key)) {
			throw new Error(
				`State cannot be loaded! "${key}" is not a loadable state property on "${name}".`,
			);
		}
	}
};

const collectSerializedExomes = (
	value: any,
	records: Map<string, SerializedExome[]>,
): void => {
	if (!value || typeof value !== "object") {
		return;
	}

	if (Array.isArray(value)) {
		for (const item of value) {
			collectSerializedExomes(item, records);
		}
		return;
	}

	if (isSerializedExome(value)) {
		if (typeof value.$$exome_id !== "string" || !value.$$exome_id) {
			throw new Error(
				"State cannot be loaded! Saved Exome instance has an invalid id.",
			);
		}

		for (const key of Object.keys(value)) {
			if (key !== "$$exome_id") {
				collectSerializedExomes(value[key], records);
			}
		}

		const states = records.get(value.$$exome_id);
		if (states) {
			states.push(value);
		} else {
			records.set(value.$$exome_id, [value]);
		}
		return;
	}

	for (const key of Object.keys(value)) {
		collectSerializedExomes(value[key], records);
	}
};

const reviveStateValue = (
	value: any,
	instances: Map<string, Exome>,
	pendingState: Map<string, Map<string, any>>,
): any => {
	if (!value || typeof value !== "object") {
		return value;
	}

	if (Array.isArray(value)) {
		return value.map((item) =>
			reviveStateValue(item, instances, pendingState),
		);
	}

	if (isSerializedExome(value)) {
		const instance = instances.get(value.$$exome_id) as Exome;
		const instanceState = pendingState.get(value.$$exome_id) as Map<
			string,
			any
		>;
		const revivedState = new Map<string, any>();

		for (const key of Object.keys(value)) {
			if (key !== "$$exome_id") {
				revivedState.set(
					key,
					reviveStateValue(value[key], instances, pendingState),
				);
			}
		}
		for (const [key, revivedValue] of revivedState) {
			instanceState.set(key, revivedValue);
		}

		return instance;
	}

	const output: Record<string, any> = {};
	for (const key of Object.keys(value)) {
		output[key] = reviveStateValue(value[key], instances, pendingState);
	}
	return output;
};

const assignState = (instance: Exome, state: Map<string, any>): void => {
	for (const [key, value] of state) {
		Object.defineProperty(instance, key, { value });
	}
};

/**
 * For `loadState`` to know what stores to build instances from, we must make sure we register them.
 *
 * @example:
 * ```ts
 * registerLoadable({
 *   CounterStore,
 * })
 * ```
 */
export const registerLoadable = (config: Record<string, any>): void => {
	Object.keys(config).forEach((key) => {
		config[key].prototype[exomeName] = key;

		loadableExomes.set(key, config[key]);
	});
};

/**
 * Loads saved store into existing store instance. It will rebuild all children stores too.
 *
 * @example:
 * ```ts
 * const counterStore = new CounterStore()
 * const savedStore = `{"$$exome_id":"CounterStore-LS5WUJPF17SF","count":200}`
 *
 * loadState(counterStore, savedStore)
 * ```
 */
export const loadState = (store: Exome, state: string): any => {
	if (!state || typeof state !== "string") {
		throw new Error(
			`State was not loaded. Passed state must be string, instead received "${typeof state}".`,
		);
	}

	const output = JSON.parse(state);

	if (
		!isSerializedExome(output) ||
		typeof output.$$exome_id !== "string" ||
		!output.$$exome_id
	) {
		throw new Error(
			"State was not loaded. Passed state string is not saved Exome instance.",
		);
	}

	validateStateGraph(output);
	validateStateFields(store, output, store.constructor.name);

	const records = new Map<string, SerializedExome[]>();
	for (const key of Object.keys(output)) {
		if (key !== "$$exome_id") {
			collectSerializedExomes(output[key], records);
		}
	}

	const instances = new Map<string, Exome>();
	const pendingState = new Map<string, Map<string, any>>();

	for (const [localId, states] of records) {
		const [name] = localId.split("-");
		const StoreExome = loadableExomes.get(name);

		if (!StoreExome) {
			throw new Error(
				`State cannot be loaded! "${name}" was not registered via \`registerLoadable\`.`,
			);
		}

		let instance: Exome;
		try {
			instance = new StoreExome();
		} catch (_error) {
			throw new Error(
				`State cannot be loaded! "${name}.constructor" has logic that prevents state from being loaded.`,
			);
		}

		for (const nestedState of states) {
			validateStateFields(instance, nestedState, name);
		}

		instances.set(localId, instance);
		pendingState.set(localId, new Map());
	}

	const data: Record<string, any> = {};
	const rootState = new Map<string, any>();
	for (const key of Object.keys(output)) {
		if (key !== "$$exome_id") {
			const value = reviveStateValue(output[key], instances, pendingState);
			data[key] = value;
			rootState.set(key, value);
		}
	}

	for (const [localId, instance] of instances) {
		const [name] = localId.split("-");
		try {
			const after = runMiddleware(instance, "LOAD_STATE", []);

			instance[exomeId] = localId;
			assignState(instance, pendingState.get(localId) as Map<string, any>);

			after();
		} catch (_error) {
			throw new Error(
				`State cannot be loaded! "${name}.constructor" has logic that prevents state from being loaded.`,
			);
		}
	}

	const previousState = new Map<string, PropertyDescriptor>();
	for (const key of Object.keys(data)) {
		previousState.set(
			key,
			Object.getOwnPropertyDescriptor(store, key) as PropertyDescriptor,
		);
	}

	const after = runMiddleware(store, "LOAD_STATE", []);

	try {
		assignState(store, rootState);
		after();

		// Run view update after state has been loaded
		updateAll();
	} catch (error) {
		for (const [key, descriptor] of previousState) {
			Object.defineProperty(store, key, descriptor);
		}
		throw error;
	}

	return data;
};
