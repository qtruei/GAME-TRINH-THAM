import test from 'node:test';
import assert from 'node:assert/strict';
import { createMobileResolution } from '../wwwroot/js/gameplay/mobileResolution.js';

function session() {
  const controller = createMobileResolution();
  let scale = 1;
  return (count, ms, loaded = true) => {
    for (let i = 0; i < count; i++) scale = controller.sample(ms, scale, loaded);
    return scale;
  };
}

test('mobile reduces load during streaming, recovers gradually after it ends', () => {
  const run = session();
  assert.equal(run(45, 34, false), 0.86);
  assert.equal(run(200, 34, false), 0.72);
  assert.equal(run(500, 16, false), 0.72);
  assert.equal(run(380, 16), 0.79);
  assert.equal(run(1800, 16), 1);
});

test('mobile ignores isolated stalls, resets on resume and responds to sustained load', () => {
  const run = session();
  run(1, 150);
  assert.equal(run(90, 16), 1);
  run(1, 0);
  assert.equal(run(75, 20), 1);
  run(1, 950);
  assert.equal(run(75, 20), 1);
  assert.equal(run(75, 20), 0.92);
});
