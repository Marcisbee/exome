import { fake } from "sinon";
import { test } from "uvu";
import assert from "uvu/assert";

import { Exome } from "./constructor";
import {
	addMiddleware,
	middleware,
	runMiddleware,
	startMiddleware,
} from "./middleware";

import { onAction } from "./on-action";
import { subscribe } from "./subscribe";

test.before.each(() => {
	middleware.splice(0, 100);
});

test("exports `onAction`", () => {
	assert.ok(onAction);
});

test("that `onAction` is function", () => {
	assert.instance(onAction, Function);
});

test("adds before middleware without errors", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const person = new Person("John");
	const handler = fake();

	onAction(Person, "rename", handler, "before");

	const after = runMiddleware(person, "rename", [1]);

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [person, "rename", [1]]);

	after();

	assert.equal(handler.callCount, 1);
});

test("adds after middleware without errors", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const person = new Person("John");
	const handler = fake();

	onAction(Person, "rename", handler, "after");

	const after = runMiddleware(person, "rename", [1]);

	assert.equal(handler.callCount, 0);

	after();

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [person, "rename", [1], undefined, undefined]);
});

test("adds after middleware with error", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const person = new Person("John");
	const handler = fake();

	onAction(Person, "rename", handler, "after");

	const after = runMiddleware(person, "rename", [1]);

	assert.equal(handler.callCount, 0);

	after(new Error("test error"));

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		[1],
		new Error("test error"),
		undefined,
	]);
});

test("adds after middleware with response", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const person = new Person("John");
	const handler = fake();

	onAction(Person, "rename", handler, "after");

	const after = runMiddleware(person, "rename", [1]);

	assert.equal(handler.callCount, 0);

	after(undefined, "test response");

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		[1],
		undefined,
		"test response",
	]);
});

test("calls NEW action correctly", async () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const handler = fake();
	onAction(Person, "NEW", handler);

	assert.equal(handler.callCount, 0);

	new Person("John");

	await new Promise((resolve) => setTimeout(resolve, 0));

	assert.equal(handler.callCount, 1);
	assert.instance(handler.args[0][0], Person);
	assert.equal(handler.args[0][1], "NEW");
	assert.equal(handler.args[0][2].length, 0);
});

test("calls LOAD_STATE action correctly before", async () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const handler = fake();
	onAction(Person, "LOAD_STATE", handler, "before");

	assert.equal(handler.callCount, 0);

	const instance = new Person("John");

	runMiddleware(instance, "LOAD_STATE", []);

	assert.equal(handler.callCount, 1);
	assert.instance(handler.args[0][0], Person);
	assert.equal(handler.args[0][1], "LOAD_STATE");
	assert.equal(handler.args[0][2].length, 0);
});

test("calls LOAD_STATE action correctly after", async () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const handler = fake();
	onAction(Person, "LOAD_STATE", handler, "after");

	assert.equal(handler.callCount, 0);

	const instance = new Person("John");

	await new Promise((resolve) => setTimeout(resolve, 0));

	const after = runMiddleware(instance, "LOAD_STATE", []);
	after();

	assert.equal(handler.callCount, 1);
	assert.instance(handler.args[0][0], Person);
	assert.equal(handler.args[0][1], "LOAD_STATE");
	assert.equal(handler.args[0][2].length, 0);
});

test("calls any action correctly", async () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const handler = fake();
	onAction(Person, null, handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	await new Promise((resolve) => setTimeout(resolve, 0));

	assert.equal(handler.callCount, 1);
	assert.instance(handler.args[0][0], Person);
	assert.equal(handler.args[0][1], "NEW");
	assert.equal(handler.args[0][2].length, 0);

	person.rename("Jane");

	assert.equal(handler.callCount, 2);
	assert.equal(handler.args[1], [
		person,
		"rename",
		["Jane"],
		undefined,
		undefined,
	]);
});

test("calls custom action correctly", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const handler = fake();
	onAction(Person, "rename", handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	assert.equal(handler.callCount, 0);

	person.rename("Jane");

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		["Jane"],
		undefined,
		undefined,
	]);
});

test("calls custom action correctly with error", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			throw new Error("Test error in action");
		}
	}

	const handler = fake();
	onAction(Person, "rename", handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	assert.equal(handler.callCount, 0);

	assert.throws(() => person.rename("Jane"), "Test error in action");

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		["Jane"],
		new Error("Test error in action"),
		undefined,
	]);
});

test("calls custom action correctly with response", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			return "Test response in action";
		}
	}

	const handler = fake();
	onAction(Person, "rename", handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	assert.equal(handler.callCount, 0);

	person.rename("Jane");

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		["Jane"],
		undefined,
		"Test response in action",
	]);
});

test("calls custom async action correctly with error", async () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public async rename(name: string) {
			throw new Error("Test error in action");
		}
	}

	const handler = fake();
	onAction(Person, "rename", handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	assert.equal(handler.callCount, 0);

	try {
		await person.rename("Jane");
		assert.unreachable("should have thrown");
	} catch (err) {
		assert.ok(err instanceof Error);
		assert.match(err.message, "Test error in action");
	}

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		["Jane"],
		new Error("Test error in action"),
		undefined,
	]);
});

test("calls custom async action correctly with response", async () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public async rename(name: string) {
			return "Test response in action";
		}
	}

	const handler = fake();
	onAction(Person, "rename", handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	assert.equal(handler.callCount, 0);

	await person.rename("Jane");

	assert.equal(handler.callCount, 1);
	assert.equal(handler.args[0], [
		person,
		"rename",
		["Jane"],
		undefined,
		"Test response in action",
	]);
});

test("unmatched and before-only listeners leave no completion array", () => {
	class Root extends Exome {}
	class Item extends Exome {
		add(n: number) {
			return n + 1;
		}
		clear() {}
	}

	const miss = fake();
	onAction(Root, "NEW", miss);
	const item = new Item();
	assert.is(startMiddleware(item, "add", [1]), undefined);

	const before = fake();
	onAction(Item, "clear", miss);
	onAction(Item, "add", before, "before");
	assert.is(startMiddleware(item, "add", [2]), undefined);

	const listener = fake();
	const unsubscribe = subscribe(item, listener);
	try {
		assert.is(item.add(3), 4);
		assert.is(listener.callCount, 1);
		assert.is(miss.callCount, 0);
		assert.equal(before.args, [
			[item, "add", [2]],
			[item, "add", [3]],
		]);
	} finally {
		unsubscribe();
	}
});

test("mixed middleware preserves the completion receiver and callback order", () => {
	const store = new Exome();
	const events: string[] = [];
	function first(this: unknown[]) {
		assert.is(this.length, 5);
		assert.equal(Object.keys(this), ["0", "1", "2", "3"]);
		assert.is(this[0], undefined);
		assert.is(this[1], first);
		assert.is(this[2], undefined);
		events.push("first");
	}
	onAction(Exome, "NEW", () => assert.unreachable());
	addMiddleware(() => first);
	addMiddleware(() => stopLast());
	onAction(Exome, null, () => events.push("last"));
	const stopLast = addMiddleware(() => assert.unreachable());
	const finish = runMiddleware(store, "save", []);
	assert.equal(events, []);
	finish();
	assert.equal(events, ["first", "last"]);
});

test("dispatch observes removals but stops at the original registration count", () => {
	const store = new Exome();
	const events: string[] = [];
	const stopFirst = addMiddleware(() => {
		events.push("first");
		stopFirst();
		addMiddleware(() => {
			events.push("replacement");
		});
		addMiddleware(() => assert.unreachable());
		return () => events.push("after first");
	});
	// Removing the first entry shifts the next one into the visited slot.
	addMiddleware(() => assert.unreachable());
	addMiddleware(() => {
		events.push("third");
	});
	runMiddleware(store, "save", [])();
	assert.equal(events, ["first", "third", "replacement", "after first"]);
});

test("pending actions keep their original middleware and notify current subscribers first", async () => {
	class Store extends Exome {
		async read() {
			return 42;
		}
	}

	const store = new Store();
	const events: string[] = [];
	const first = store.read();
	const stop = onAction(
		Store,
		"read",
		(_store, _action, _args, error, result) => {
			assert.is(error, undefined);
			events.push(`after ${result}`);
		},
	);
	const second = store.read();
	stop();
	const unsubscribe = subscribe(store, () => events.push("update"));
	try {
		assert.equal(events, []);
		assert.equal(await Promise.all([first, second]), [42, 42]);
		assert.equal(events, ["update", "update", "after 42"]);
	} finally {
		unsubscribe();
	}
});

test("manual completion still updates subscribers without middleware, except for NEW", () => {
	const store = new Exome();
	const finish = runMiddleware(store, "save", []);
	const finishNew = runMiddleware(store, "NEW", []);
	const listener = fake();
	const unsubscribe = subscribe(store, listener);
	try {
		finishNew();
		assert.is(listener.callCount, 0);
		finish();
		assert.is(listener.callCount, 1);
		finish(new Error("failed"));
		assert.is(listener.callCount, 2);
	} finally {
		unsubscribe();
	}
});

test("unsubscribes correctly", () => {
	class Person extends Exome {
		constructor(public name?: string) {
			super();
		}

		public rename(name: string) {
			this.name = name;
		}
	}

	const handler = fake();
	const unsubscribe = onAction(Person, "rename", handler);

	assert.equal(handler.callCount, 0);

	const person = new Person("John");

	assert.equal(handler.callCount, 0);

	person.rename("Jane");

	assert.equal(handler.callCount, 1);

	person.rename("Janine");

	assert.equal(handler.callCount, 2);

	unsubscribe();

	assert.equal(handler.callCount, 2);
});

test.run();
