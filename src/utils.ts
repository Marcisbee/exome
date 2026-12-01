/**
 * @module exome/utils
 */
import { type Exome, addMiddleware, update } from "exome";

interface ActionStatus<E = any, R = any> {
	loading: boolean;
	error: false | E;
	response: void | R;
	unsubscribe: () => void;
}

const actionStatusCache = new WeakMap<Exome, Map<PropertyKey, ActionStatus>>();

/**
 * Subscribes to specific action in specific instance and returns satus about that action.
 */
export function getActionStatus<E = Error, T extends Exome = any, R = any>(
	store: T,
	action: keyof T,
): ActionStatus<E, R> {
	let storeCache = actionStatusCache.get(store);
	if (!storeCache) {
		storeCache = new Map();
		actionStatusCache.set(store, storeCache);
	}

	const cached = storeCache.get(action);

	if (cached) {
		return cached;
	}

	const status: ActionStatus<E, R> = {
		loading: false,
		error: false,
		response: undefined,
		unsubscribe() {
			unsubscribe();
			if (storeCache.get(action) !== status) {
				return;
			}
			storeCache.delete(action);
			if (storeCache.size === 0) {
				actionStatusCache.delete(store);
			}
		},
	};
	storeCache.set(action, status);

	let actionIndex = 0;

	const unsubscribe = addMiddleware((instance, targetAction, payload) => {
		if (instance !== store || targetAction !== action) {
			return;
		}

		actionIndex++;
		const currentActionIndex = actionIndex;
		status.loading = true;
		status.error = false;
		status.response = undefined;

		update(instance);

		return (error, response) => {
			if (currentActionIndex !== actionIndex) {
				return;
			}

			status.loading = false;
			status.error = error || false;
			status.response = response || undefined;

			update(instance);
		};
	});

	return status;
}
