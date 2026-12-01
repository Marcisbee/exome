import { test } from "uvu";
import assert from "uvu/assert";

import { Exome, exomeId, getExomeId } from "exome";
import { loadState, registerLoadable, saveState } from "exome/state";

test("exports `loadState`", () => {
	assert.ok(loadState);
});

test("that `loadState` is function", () => {
	assert.instance(loadState, Function);
});

test("throws error if `undefined` is passed in", () => {
	const target = new Exome();

	assert.throws(() => {
		loadState(target, undefined as any);
	});
});

test("throws error if `null` is passed in", () => {
	const target = new Exome();

	assert.throws(() => {
		loadState(target, null as any);
	});
});

test('throws error if "null" is passed in', () => {
	const target = new Exome();

	assert.throws(() => {
		loadState(target, "null");
	});
});

test('throws error if "{}" is passed in', () => {
	const target = new Exome();

	assert.throws(() => {
		loadState(target, "{}");
	});
});

test('throws error if "{}" is passed in', () => {
	const target = new Exome();

	assert.throws(() => {
		loadState(target, "{}");
	});
});

test("doesn't modify root id of Exome instance", () => {
	const target = new Exome();
	const state = JSON.stringify({
		$$exome_id: "Exome-1",
	});

	loadState(target, state);

	assert.not.equal(target[exomeId], "Exome-1");
});

test("assigns simple property to Exome instance", () => {
	class Person extends Exome {
		public name?: string;
	}
	const target = new Person();
	const state = JSON.stringify({
		$$exome_id: "Person-1",
		name: "John",
	});

	loadState(target, state);

	assert.equal(target.name, "John");
});

test("throws error if class is missing", () => {
	class Person extends Exome {
		public name?: string;
		public friends: Person[] = [];
	}
	const target = new Person();
	const state = JSON.stringify({
		$$exome_id: "Person-1",
		name: "John",
		friends: [
			{
				$$exome_id: "Person-2",
				name: "Jane",
			},
		],
	});

	assert.throws(() => loadState(target, state));
});

test("rejects inherited constructor names that were not registered", () => {
	class Store extends Exome {
		public child?: Exome;
	}
	const target = new Store();
	const state = JSON.stringify({
		$$exome_id: "Store-1",
		child: {
			$$exome_id: "constructor-1",
			value: "untrusted",
		},
	});

	assert.throws(() => loadState(target, state));
	assert.is(target.child, undefined);
});

test("loads constructor names that were explicitly registered", () => {
	class Child extends Exome {
		public value = "";
	}
	class Store extends Exome {
		public child?: Child;
	}
	const target = new Store();
	const state = JSON.stringify({
		$$exome_id: "Store-1",
		child: {
			$$exome_id: "constructor-1",
			value: "trusted",
		},
	});

	registerLoadable({ constructor: Child });
	loadState(target, state);

	assert.instance(target.child, Child);
	assert.equal(target.child?.value, "trusted");
});

test("assigns nested property to Exome instance", () => {
	class Person extends Exome {
		public name?: string;
		public friends: Person[] = [];
	}
	const target = new Person();
	const state = JSON.stringify({
		$$exome_id: "Person-1",
		name: "John",
		friends: [
			{
				$$exome_id: "Person-2",
				name: "Jane",
			},
		],
	});

	registerLoadable({
		Person,
	});

	loadState(target, state);

	assert.equal(target.name, "John");
	assert.equal(target.friends.length, 1);
	assert.instance(target.friends[0], Person);
	assert.equal(target.friends[0].name, "Jane");
	assert.equal(target.friends[0].friends, []);
	assert.equal(target.friends[0][exomeId], "Person-2");
});

test("assigns circular property to Exome instance", () => {
	class Dog extends Exome {
		public name?: string;
	}
	class Person extends Exome {
		public name?: string;
		public dogs: Dog[] = [];
	}
	class Store extends Exome {
		public persons: Person[] = [];
	}
	const target = new Store();
	const state = JSON.stringify({
		$$exome_id: "Store-1",
		persons: [
			{
				$$exome_id: "Person-1",
				name: "John",
				dogs: [
					{
						$$exome_id: "Dog-1",
						name: "Andy",
					},
					{
						$$exome_id: "Dog-2",
						name: "Buttons",
					},
				],
			},
			{
				$$exome_id: "Person-2",
				name: "Jane",
				dogs: [
					{
						$$exome_id: "Dog-1",
						name: "Andy",
					},
				],
			},
		],
	});

	registerLoadable({
		Person,
		Dog,
	});

	loadState(target, state);

	assert.equal(target.persons.length, 2);
	assert.instance(target.persons[0], Person);
	assert.equal(target.persons[0].name, "John");

	assert.equal(target.persons[0].dogs.length, 2);
	assert.instance(target.persons[0].dogs[0], Dog);
	assert.equal(target.persons[0].dogs[0].name, "Andy");

	assert.instance(target.persons[0].dogs[1], Dog);
	assert.equal(target.persons[0].dogs[1].name, "Buttons");

	assert.instance(target.persons[1], Person);
	assert.equal(target.persons[1].name, "Jane");

	assert.equal(target.persons[1].dogs.length, 1);
	assert.instance(target.persons[1].dogs[0], Dog);
	assert.equal(target.persons[1].dogs[0].name, "Andy");

	assert.is(target.persons[0].dogs[0] === target.persons[1].dogs[0], true);
});

test("throws error if Exome instance cannot be constructed", () => {
	class Person extends Exome {
		public friends: Person[] = [];

		constructor(public name: string) {
			super();

			if (!name) {
				throw new Error("`name` must be defined");
			}
		}
	}
	const target = new Person("Jeff");
	const state = JSON.stringify({
		$$exome_id: "Person-1",
		name: "John",
		friends: [
			{
				$$exome_id: "Person-2",
				name: "Phil",
			},
		],
	});

	registerLoadable({
		Person,
	});

	assert.throws(() => loadState(target, state));
});

test("creates proper instances with minified class names", () => {
	class P extends Exome {
		public friends: P[] = [];

		constructor(public name: string) {
			super();
		}
	}
	const target = new P("Jeff");
	const state = JSON.stringify({
		$$exome_id: "Person-1",
		name: "John",
		friends: [
			{
				$$exome_id: "Person-2",
				name: "Phil",
			},
		],
	});

	registerLoadable({
		Person: P,
	});

	loadState(target, state);

	assert.equal(target.name, "John");

	assert.equal(target.friends.length, 1);
	assert.instance(target.friends[0], P);
	assert.equal(target.friends[0].name, "Phil");
});

test("creates proper instances with circular state", () => {
	class Person extends Exome {
		constructor(
			public name: string,
			public friends: Person[],
		) {
			super();
		}
	}

	class Store extends Exome {
		constructor(public persons: Person[]) {
			super();
		}
	}

	const target = new Store([]);

	const state = JSON.stringify({
		$$exome_id: "Store-123",
		persons: [
			{
				$$exome_id: "Person-123",
				name: "John",
				friends: [
					{
						$$exome_id: "Person-123",
					},
				],
			},
		],
	});

	registerLoadable({ Person, Store });

	loadState(target, state);

	assert.equal(target.persons.length, 1);
	assert.equal(target.persons[0].name, "John");
	assert.equal(target.persons[0].friends.length, 1);
	assert.is(target.persons[0].friends[0], target.persons[0]);
});

test("rejects unsafe root properties without changing the store", () => {
	class Store extends Exome {
		public count = 1;

		public increment() {
			this.count += 1;
		}

		public get doubled() {
			return this.count * 2;
		}

		public set doubled(value: number) {
			this.count = value / 2;
		}
	}

	const unsafeProperties = [
		'"__proto__":{"polluted":true}',
		'"prototype":{}',
		'"constructor":null',
		'"increment":null',
		'"doubled":10',
	];

	for (const unsafeProperty of unsafeProperties) {
		const target = new Store();
		const prototype = Object.getPrototypeOf(target);
		const state = `{"$$exome_id":"Store-1","count":2,${unsafeProperty}}`;

		assert.throws(() => loadState(target, state));
		assert.equal(target.count, 1);
		assert.is(Object.getPrototypeOf(target), prototype);
		assert.instance(target, Store);
		assert.instance(target.increment, Function);
		assert.equal(target.doubled, 2);
	}
});

test("rejects unsafe first-seen nested state before changing the root", () => {
	class Person extends Exome {
		public name = "default";
	}
	class Store extends Exome {
		public status = "original";
		public person: Person | undefined = undefined;
	}

	registerLoadable({ Person });

	const target = new Store();
	const state = `{"$$exome_id":"Store-1","status":"changed","person":{"$$exome_id":"Person-1","name":"John","__proto__":{}}}`;

	assert.throws(() => loadState(target, state));
	assert.equal(target.status, "original");
	assert.is(target.person, undefined);
	assert.instance(target, Store);
});

test("rejects unsafe repeated-id state before changing the root", () => {
	class Person extends Exome {
		public name = "default";

		public rename() {}
	}
	class Store extends Exome {
		public status = "original";
		public people: Person[] = [];
	}

	registerLoadable({ Person });

	const target = new Store();
	const state = JSON.stringify({
		$$exome_id: "Store-1",
		status: "changed",
		people: [
			{ $$exome_id: "Person-1", name: "John" },
			{ $$exome_id: "Person-1", rename: null },
		],
	});

	assert.throws(() => loadState(target, state));
	assert.equal(target.status, "original");
	assert.equal(target.people, []);
	assert.instance(target, Store);
});

test("loads declared state while preserving actions and shared references", () => {
	class Person extends Exome {
		public name = "default";

		public rename(name: string) {
			this.name = name;
		}
	}
	class Store extends Exome {
		public people: Person[] = [];
		public selected: Person | undefined = undefined;
	}

	registerLoadable({ Person });

	const target = new Store();
	const state = JSON.stringify({
		$$exome_id: "Store-1",
		people: [{ $$exome_id: "Person-1", name: "John" }],
		selected: { $$exome_id: "Person-1" },
	});

	loadState(target, state);

	assert.instance(target.people[0], Person);
	assert.is(target.selected, target.people[0]);
	assert.instance(target.people[0].rename, Function);
	target.people[0].rename("Jane");
	assert.equal(target.people[0].name, "Jane");
});

test("preserves bulk store identities and values across save/load with repeated entropy", () => {
	class Todo extends Exome {
		constructor(public title = "") {
			super();
		}
	}
	class TodoList extends Exome {
		public items: Todo[] = [];
		public selected?: Todo;
	}
	registerLoadable({ Todo, TodoList });

	const originalNow = Date.now;
	const originalRandom = Math.random;
	let now = originalNow();
	Date.now = () => now;
	Math.random = () => 0.5;
	try {
		const ids = new Set<string>();
		for (let run = 0; run < 10; run++) {
			// Exercise a frozen clock, clock rollback, and a later timestamp.
			now += run % 2 === 0 ? -1 : 2;
			const list = new TodoList();
			const titles = Array.from({ length: 500 }, (_, i) => `item-${run}-${i}`);
			list.items = titles.map((title) => new Todo(title));
			list.selected = list.items[250];
			for (const item of list.items) {
				ids.add(getExomeId(item));
			}

			const copy = new TodoList();
			loadState(copy, saveState(list));
			assert.equal(
				copy.items.map((item) => item.title),
				titles,
			);
			assert.is(new Set(copy.items).size, 500);
			assert.equal(copy.items.map(getExomeId), list.items.map(getExomeId));
			assert.is(copy.selected, copy.items[250]);
		}
		assert.is(ids.size, 5000);
	} finally {
		Date.now = originalNow;
		Math.random = originalRandom;
	}
});

test.run();
