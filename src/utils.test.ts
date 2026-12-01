import { spawnSync } from "node:child_process";
import proxyquire from "proxyquire";
import { suite } from "uvu";
import assert from "uvu/assert";

import { Exome, addMiddleware, update } from "./exome.ts";
import { middleware } from "./middleware.ts";

const loadUtils = () =>
	proxyquire.noCallThru().load<typeof import("./utils.ts")>("./utils.ts", {
		exome: {
			Exome,
			addMiddleware,
			update,
		},
	});

{
	const test = suite("getActionStatus");
	let getActionStatus: typeof import("./utils.ts").getActionStatus;
	test.before(() => {
		({ getActionStatus } = loadUtils());
	});

	test("exports `getActionStatus`", () => {
		assert.ok(getActionStatus);
	});

	test("that `getActionStatus` is function", () => {
		assert.instance(getActionStatus, Function);
	});

	test("returns same instance if same store + action", () => {
		class TestStore extends Exome {
			public async run1() {}
			public async run2() {}
		}
		const test1 = new TestStore();
		const test2 = new TestStore();

		const test1run1_1 = getActionStatus(test1, "run1");
		const test1run1_2 = getActionStatus(test1, "run1");
		const test1run2_1 = getActionStatus(test1, "run2");

		assert.ok(test1run1_1 === test1run1_2);
		assert.not(test1run1_1 === test1run2_1);

		const test2run1_1 = getActionStatus(test2, "run1");

		assert.not(test1run1_1 === test2run1_1);
	});

	test("uses one shared middleware for all statuses", () => {
		class TestStore extends Exome {
			public async run1() {}
			public async run2() {}
		}
		const initialMiddlewareCount = middleware.length;
		const test1 = new TestStore();
		const test2 = new TestStore();
		const statuses = [
			getActionStatus(test1, "run1"),
			getActionStatus(test1, "run2"),
			getActionStatus(test2, "run1"),
		];

		assert.equal(middleware.length, initialMiddlewareCount);
		for (const status of statuses) status.unsubscribe();
		assert.equal(middleware.length, initialMiddlewareCount);
	});

	test("returns same instance if not unsubscribed", () => {
		class TestStore extends Exome {
			public async run() {}
		}
		const test1 = new TestStore();

		const test1run_1 = getActionStatus(test1, "run");

		test1run_1.unsubscribe();

		const test1run_2 = getActionStatus(test1, "run");

		assert.not(test1run_1 === test1run_2);
	});

	test("unsubscribe is idempotent and preserves replacement statuses", () => {
		class TestStore extends Exome {
			public async run() {}
		}
		const test1 = new TestStore();
		const original = getActionStatus(test1, "run");

		original.unsubscribe();
		const replacement = getActionStatus(test1, "run");
		original.unsubscribe();

		assert.ok(getActionStatus(test1, "run") === replacement);
	});

	test("returns loading status", async () => {
		class TestStore extends Exome {
			public get status() {
				return getActionStatus(this, "run");
			}
			public async run() {}
		}
		const test1 = new TestStore();

		// biome-ignore lint/suspicious/noSelfCompare: it's a getter, not pointless!
		assert.ok(test1.status === test1.status);

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":false,"error":false}`,
		);

		const promise = test1.run();

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":true,"error":false}`,
		);

		await promise;

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":false,"error":false}`,
		);
	});

	test("returns error status", async () => {
		class TestStore extends Exome {
			public get status() {
				return getActionStatus(this, "run");
			}
			public async run() {
				throw new Error("Poop");
			}
		}
		const test1 = new TestStore();

		// biome-ignore lint/suspicious/noSelfCompare: it's a getter, not pointless!
		assert.ok(test1.status === test1.status);

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":false,"error":false}`,
		);

		const promise = test1.run();

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":true,"error":false}`,
		);

		try {
			await promise;
		} catch (_) {}

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":false,"error":{}}`,
		);
		assert.instance(test1.status.error, Error);
		assert.equal(String(test1.status.error), "Error: Poop");
	});

	test("returns response", async () => {
		class TestStore extends Exome {
			public get status() {
				return getActionStatus(this, "run");
			}
			public async run() {
				return "Poop";
			}
		}
		const test1 = new TestStore();

		// biome-ignore lint/suspicious/noSelfCompare: it's a getter, not pointless!
		assert.ok(test1.status === test1.status);

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":false,"error":false}`,
		);

		const promise = test1.run();

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":true,"error":false}`,
		);

		try {
			await promise;
		} catch (_) {}

		assert.snapshot(
			JSON.stringify(test1.status),
			`{"loading":false,"error":false,"response":"Poop"}`,
		);
	});

	test.run();
}

{
	const test = suite("getActionStatus lifecycle");

	test("does not retain transient stores", () => {
		const result = spawnSync(
			process.execPath,
			[
				"--expose-gc",
				"-r",
				"esbuild-register",
				"-e",
				`
			const assert = require("node:assert/strict");
			const exome = require("./src/exome.ts");
			const { getActionStatus } = require("proxyquire").noCallThru()
				.load("./src/utils.ts", { exome });
			class Store extends exome.Exome {
				run() { return { store: this }; }
			}
			(async () => {
				let retired = new Store();
				getActionStatus(retired, "run");
				retired.run();
				const ref = new WeakRef(retired);
				await Promise.resolve();
				retired = null;
				for (let i = 0; i < 100; i++) {
					await new Promise(resolve => setTimeout(resolve, 10));
					global.gc();
					if (!ref.deref()) break;
				}
				assert.equal(ref.deref(), undefined, "action status retained the unused store");
			})().catch(error => { console.error(error); process.exitCode = 1; });
			`,
			],
			{ encoding: "utf8", timeout: 15000 },
		);

		assert.is(result.status, 0, result.stderr || String(result.error));
	});

	test.run();
}
