import { FUNCTION } from "./constants.ts";
import type { Exome } from "./constructor.ts";
import { update } from "./subscribe.ts";

export type Middleware = (
	instance: Exome,
	action: string,
	payload: any[],
) => void | ((error?: Error, response?: any) => void);

export const middleware: Middleware[] = [];

/**
 * Listens to middleware calls for any store instance.
 */
export const addMiddleware = (fn: Middleware): (() => void) => {
	middleware.push(fn);
	let disposed = false;

	return () => {
		if (disposed) return;
		disposed = true;

		const index = middleware.indexOf(fn);
		if (index !== -1) middleware.splice(index, 1);
	};
};

export function startMiddleware(parent: Exome, key: string, args: any[]) {
	// Like Array.map, bound the pass by the original length but read live
	// entries. Middleware can add or remove registrations during dispatch.
	const length = middleware.length;
	let after: ReturnType<Middleware>[] | undefined;
	for (let i = 0; i < length && i < middleware.length; i++) {
		const fn = middleware[i];
		const callback = fn(parent, key, args);
		if (callback === undefined && !after) continue;

		// Allocate only on the first result. Completion callbacks receive this
		// array as their `this`, so preserve the original slots, even on a miss.
		if (!after) {
			after = new Array(length);
			for (let j = 0; j < i; j++) after[j] = undefined;
		}
		after[i] = callback;
	}
	return after;
}

export function finishMiddleware(
	parent: Exome,
	key: string,
	after: ReturnType<typeof startMiddleware>,
	error?: Error,
	response?: any,
) {
	if (key !== "NEW") update(parent);
	if (!after) return;

	const length = after.length;
	for (let i = 0; i < length; i++) {
		if (typeof after[i] === FUNCTION) {
			(after[i] as (error?: Error, response?: any) => void)(error, response);
		}
	}
}

/**
 * Triggers middleware for a store and returns a callback to complete the action.
 */
export const runMiddleware = (
	parent: Parameters<Middleware>[0],
	key: Parameters<Middleware>[1],
	args: Parameters<Middleware>[2],
): ((error?: Error, response?: any) => void) => {
	const after = startMiddleware(parent, key, args);

	return (error?: Error, response?: any) => {
		finishMiddleware(parent, key, after, error, response);
	};
};
