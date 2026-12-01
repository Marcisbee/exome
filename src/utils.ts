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

const actionStatusCache = new WeakMap<
	Exome,
	Map<PropertyKey, ActionStatus>
>();
const actionStatusIndex = new WeakMap<ActionStatus, number>();

addMiddleware((instance, targetAction) => {
	const cached = actionStatusCache.get(instance)?.get(targetAction);

	if (!cached) {
		return;
	}

	const currentActionIndex = (actionStatusIndex.get(cached) || 0) + 1;
	actionStatusIndex.set(cached, currentActionIndex);
	cached.loading = true;
	cached.error = false;
	cached.response = undefined;

	update(instance);

	return (error, response) => {
		if (currentActionIndex !== actionStatusIndex.get(cached)) {
			return;
		}

		cached.loading = false;
		cached.error = error || false;
		cached.response = response || undefined;

		update(instance);
	};
});

/**
 * Subscribes to specific action in specific instance and returns satus about that action.
 */
export function getActionStatus<E = Error, T extends Exome = any, R = any>(
	store: T,
	action: keyof T,
): ActionStatus<E, R> {
	let statuses = actionStatusCache.get(store);
	if (!statuses) {
		statuses = new Map();
		actionStatusCache.set(store, statuses);
	}

	const existing = statuses.get(action);

	if (existing) {
		return existing;
	}

	let owner: typeof statuses | undefined = statuses;
	const cached: ActionStatus<E, R> = {
		loading: false,
		error: false,
		response: undefined,
		unsubscribe() {
			if (!owner) {
				return;
			}

			owner.delete(action);
			owner = undefined;
		},
	};

	statuses.set(action, cached);

	return cached;
}
