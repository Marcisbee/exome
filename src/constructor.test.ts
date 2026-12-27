import { createHook } from "node:async_hooks";
import { test } from "uvu";
import assert from "uvu/assert";

import { exomeId } from "./constants";
import { Exome } from "./constructor";
import { addMiddleware } from "./middleware";
import { onAction } from "./on-action";
import { subscribe } from "./subscribe";

test("exports `Exome`", () => {
	assert.instance(Exome, Function);
});

test("exome instance have `exomeId`", () => {
	const instance = new Exome();

	assert.is(typeof instance[exomeId], "string");
});

test("extended exome instance have `exomeId`", () => {
	class Person extends Exome {}
	const instance = new Person();

	assert.is(typeof instance[exomeId], "string");
});

test('exome instance has "Exome" in id', () => {
	const instance = new Exome();

	assert.match(instance[exomeId], /^Exome-[A-Z0-9]+$/);
});

test('extended exome instance has "Person" in id', () => {
	class Person extends Exome {}
	const instance = new Person();

	assert.match(instance[exomeId], /^Person-[A-Z0-9]+$/);
});

test('extended exome instance has "Person" in id', () => {
	class Person extends Exome {}
	const instance = new Person();

	assert.match(instance[exomeId], /^Person-[A-Z0-9]+$/);
});

test("extended another class has same id", () => {
	class PersonParent extends Exome {}
	class Person extends PersonParent {}
	const instance = new Person();

	assert.match(instance[exomeId], /^Person-[A-Z0-9]+$/);
});

test("construction without NEW completion callbacks creates no promises", () => {
	class Store extends Exome {
		change() {}
	}

	let promises = 0;
	const hook = createHook({
		init(_id, type) {
			if (type === "PROMISE") promises++;
		},
	});

	let before = 0;
	hook.enable();
	try {
		new Store();
		const stopAction = onAction(Store, "change", () => assert.unreachable());
		const stopBefore = onAction(Store, "NEW", () => before++, "before");
		try {
			new Store();
		} finally {
			stopAction();
			stopBefore();
		}
	} finally {
		hook.disable();
	}
	assert.is(before, 1);
	assert.is(promises, 0);
});

test("NEW callbacks keep their order and see initialized stores after disposal", async () => {
	class Store extends Exome {
		constructor(public value: string) {
			super();
		}
	}

	const events: string[] = [];
	const stopFirst = addMiddleware((store, action) => {
		if (action !== "NEW") return;
		events.push("before");
		return () => events.push(`first ${(store as Store).value}`);
	});
	const stopSecond = onAction(Store, "NEW", (store) => {
		events.push(`second ${store.value}`);
	});
	const first = new Store("a");
	queueMicrotask(() => events.push("between"));
	new Store("b");
	stopFirst();
	stopSecond();
	const unsubscribe = subscribe(first, () => events.push("update"));
	assert.equal(events, ["before", "before"]);

	await Promise.resolve();
	unsubscribe();
	assert.equal(events, [
		"before",
		"before",
		"first a",
		"second a",
		"between",
		"first b",
		"second b",
	]);
});

test("throws error for async action", async () => {
	class TestStore extends Exome {
		public async run() {
			throw new Error("Poop");
		}
	}
	const test1 = new TestStore();

	try {
		await test1.run();
		assert.unreachable();
	} catch (err) {
		assert.instance(err, Error);
		assert.equal(err.message, "Poop");
	}
});

test.run();
