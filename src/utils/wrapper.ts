import { CONSTRUCTOR, FUNCTION } from "../constants.ts";
import type { Exome } from "../constructor.ts";
import { finishMiddleware, startMiddleware } from "../middleware.ts";

export function getAllPropertyNames(obj: any) {
	const props = [];

	// biome-ignore lint/style/noParameterAssign:
	while ((obj = Object.getPrototypeOf(obj)) && obj !== Object.prototype) {
		props.push(
			...Object.getOwnPropertyNames(obj).filter(
				(key) =>
					key !== CONSTRUCTOR &&
					obj.hasOwnProperty(key) &&
					typeof Object.getOwnPropertyDescriptor(obj, key)?.get !== FUNCTION,
			),
		);
	}

	return props;
}

function finishAsyncAction(
	output: Promise<any>,
	parent: Exome,
	key: string,
	after: ReturnType<typeof startMiddleware>,
) {
	return new Promise<any>((resolve, reject) => {
		output
			.then((result) => {
				finishMiddleware(parent, key, after, undefined, result);
				resolve(result);
			})
			.catch((error) => {
				reject(error);
				finishMiddleware(parent, key, after, error);
			});
	});
}

export const wrapper = <T extends Exome>(parent: T): T => {
	const properties = getAllPropertyNames(parent);

	for (const key of properties) {
		const value = (parent as any)[key];

		if (typeof value === FUNCTION) {
			(parent as any)[key] = (...args: any) => {
				const after = startMiddleware(parent, key, args);
				try {
					const output = value.apply(parent, args);

					if (output && typeof output.then === FUNCTION) {
						return finishAsyncAction(output, parent, key, after);
					}

					finishMiddleware(parent, key, after, undefined, output);
					return output;
				} catch (error) {
					finishMiddleware(parent, key, after, error as Error);
					throw error;
				}
			};
		}
	}

	return parent;
};
