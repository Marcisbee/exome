import { Exome, addMiddleware, update } from "../src/exome";
import { unstableExomeDevtools } from "exome/devtools";

addMiddleware(
	unstableExomeDevtools({
		name: "Exome Playground",
	}),
);

interface Joke {
	id: number;
	type: string;
	setup: string;
	punchline: string;
}

export class JokeStore extends Exome {
	public joke: Joke | null = null;
	public get loading() {
		return getActionStatus(this, "getJoke").loading;
	}
	public get error() {
		return getActionStatus(this, "getJoke").error;
	}

	public async getJoke() {
		this.joke = await fetch(
			"https://official-joke-api.appspot.com/random_joke",
		).then<Joke>((response) => response.json());
	}
}

export const jokeStore = new JokeStore();

export class CounterStore extends Exome {
	public count = 0;

	public increment() {
		this.count++;
	}

	public decrement() {
		this.count--;
	}

	public reset() {
		this.count = 0;
	}
}

export const counterStore = new CounterStore();

class Person extends Exome {
	constructor(public name: string, public friends: Person[]) {
		super();
	}

	public addFriend(friend: Person) {
		this.friends.push(friend);
	}
}

export const circularStore = new Person("John", []);

circularStore.addFriend(circularStore);

interface ActionStatusCacheObject {
	loading: boolean;
	error: false | Error;
	unsubscribe: () => void;
}

const actionStatusCache = new WeakMap<
	Exome,
	Map<PropertyKey, ActionStatusCacheObject>
>();
function getActionStatus<T extends Exome>(store: T, action: keyof T) {
	let storeCache = actionStatusCache.get(store);
	if (!storeCache) {
		storeCache = new Map();
		actionStatusCache.set(store, storeCache);
	}

	const cached = storeCache.get(action);

	if (cached) {
		return cached;
	}

	const status: ActionStatusCacheObject = {
		loading: false,
		error: false,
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

		update(instance);

		return (error) => {
			if (currentActionIndex !== actionIndex) {
				return;
			}

			status.loading = false;
			status.error = error || false;

			update(instance);
		};
	});

	return status;
}
