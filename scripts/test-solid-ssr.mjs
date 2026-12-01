import { Exome } from "exome";
import { useStore } from "exome/solid";
import { renderToString } from "solid-js/web";
import { test } from "uvu";
import * as assert from "uvu/assert";

class Counter extends Exome {
	count = 0;
	increment() {
		this.count++;
	}
}

test("Solid SSR does not retain subscriptions on a shared store", () => {
	const store = new Counter();
	const rendered = [];
	let selectorCalls = 0;
	const render = () =>
		renderToString(() => {
			const count = useStore(store, (value) => {
				selectorCalls++;
				return value.count;
			});
			rendered.push(count());
			return count();
		});

	render();
	render();
	render();
	assert.equal(rendered, [0, 0, 0]);
	assert.is(selectorCalls, 3);

	store.increment();
	assert.is(selectorCalls, 3);

	render();
	assert.equal(rendered, [0, 0, 0, 1]);
	assert.is(selectorCalls, 4);
});

test.run();
