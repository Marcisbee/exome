// Build each checkout with npm run build, then from this checkout run e.g.
// ROUNDS=12 taskset -c 4 node scripts/bench-actions.mjs ../base/dist ./dist
// Each JSON line reports median process CPU and wall time in ms, CPU median
// absolute deviation, and the individual samples. Override actions with COUNT.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";

const count = Number(process.env.COUNT ?? 1_000_000);
const rounds = Number(process.env.ROUNDS ?? 12);
const cases = [
	"action",
	"subscribed",
	"unmatchedAction",
	"sameClass",
	"multiple",
	"matched",
	"mixed",
];

async function sample(dist, name) {
	const { Exome, onAction, subscribe } = await import(
		pathToFileURL(resolve(dist, "exome.mjs"))
	);
	class Item extends Exome {
		value = 0;
		add(delta) {
			this.value += delta;
			return this.value;
		}
		clear() {
			this.value = 0;
		}
	}
	class Root extends Exome {}

	let calls = 0;
	const miss = () => assert.fail("Unrelated listener called");
	const multiple = name === "multiple" || name === "mixed";
	const matched = name === "matched" || name === "mixed";
	if (name === "unmatchedAction" || multiple) onAction(Root, "NEW", miss);
	if (name === "sameClass" || multiple) onAction(Item, "clear", miss);
	if (multiple) {
		onAction(Item, "clear", miss, "before");
		onAction(Root, null, miss);
	}
	if (matched) {
		onAction(Item, "add", (_item, _key, _args, _err, result) => {
			calls += result;
		});
	}
	const item = new Item();
	if (name === "subscribed") subscribe(item, () => calls++);
	await Promise.resolve();

	function batch(n) {
		calls = 0;
		item.value = 0;
		let sum = 0;
		for (let i = 0; i < n; i++) sum += item.add(1);
		return sum;
	}
	function check(n, sum) {
		assert.equal(sum, (n * (n + 1)) / 2);
		assert.equal(calls, matched ? sum : name === "subscribed" ? n : 0);
	}
	for (let i = 0; i < 4; i++) check(100_000, batch(100_000));
	global.gc();
	const cpuStart = process.cpuUsage();
	const start = performance.now();
	const sum = batch(count);
	await Promise.resolve();
	const wall = performance.now() - start;
	const { user, system } = process.cpuUsage(cpuStart);
	check(count, sum);
	return { cpu: (user + system) / 1000, wall };
}

function median(values) {
	const sorted = values.slice().sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? sorted[middle]
		: (sorted[middle - 1] + sorted[middle]) / 2;
}

const args = process.argv.slice(2);
if (args[0] === "--sample") {
	console.log(JSON.stringify(await sample(args[1], args[2])));
} else {
	assert(args.length, "Pass one or more built dist directories");
	assert(Number.isSafeInteger(rounds) && rounds > 0);
	assert(Number.isSafeInteger(count) && count > 0);
	const script = fileURLToPath(import.meta.url);
	console.error({
		node: process.version,
		v8: process.versions.v8,
		rounds,
		count,
	});
	for (const name of cases) {
		const builds = args.map((dist) => ({ dist, samples: [] }));
		for (let i = 0; i < rounds; i++) {
			// Rotate the starting build and give each sample a fresh process.
			for (let j = 0; j < builds.length; j++) {
				const { dist, samples } = builds[(i + j) % builds.length];
				const result = execFileSync(process.execPath, [
					"--expose-gc",
					script,
					"--sample",
					dist,
					name,
				]);
				samples.push(JSON.parse(result));
			}
		}
		for (const { dist, samples } of builds) {
			const cpu = samples.map((s) => s.cpu);
			const cpuMs = median(cpu);
			const madMs = median(cpu.map((ms) => Math.abs(ms - cpuMs)));
			const wallMs = median(samples.map((s) => s.wall));
			console.log(
				JSON.stringify({ name, dist, cpuMs, madMs, wallMs, samples }),
			);
		}
	}
}
