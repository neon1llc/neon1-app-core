// packages/tokens/test/widths-check.test.js - Which window widths are on the shared list

import test from 'node:test';
import assert from 'node:assert/strict';
import { offList } from '../src/tools/widths-check.mjs';

test('both sides of one line are on the list', () => {
  assert.deepEqual(offList('@media (max-width: 640px) { a { b: c } }'), []);
  assert.deepEqual(offList('@media (min-width: 641px) and (max-width: 900px) {'), []);
  assert.deepEqual(offList('@media screen and (min-width: 1024px) {'), []);
});

test('a width of its own, or both sides sharing a pixel, is not', () => {
  assert.deepEqual(offList('@media (max-width: 720px) {'), ['max-width: 720px']);
  assert.deepEqual(offList('@media (min-width: 640px) {'), ['min-width: 640px']);
  assert.deepEqual(offList('matchMedia("(max-width: 599px)")'), ['max-width: 599px']);
});

test('the range form is read the same way, with the width on either side', () => {
  assert.deepEqual(offList('@media (width <= 640px) {'), []);
  assert.deepEqual(offList('@media (641px <= width <= 900px) {'), []);
  assert.deepEqual(offList('@media (width > 640px) {'), []);
  assert.deepEqual(offList('@media (width < 641px) {'), []);
  assert.deepEqual(offList('@media (width >= 640px) {'), ['width >= 640px']);
  assert.deepEqual(offList('@media (width <= 720px) {'), ['width <= 720px']);
  assert.deepEqual(offList('@media (640px <= width) {'), ['640px <= width']);
});

test('a box in px, a container query, and one with its reason are left alone', () => {
  assert.deepEqual(offList('.a { max-width: 720px }'), []);
  assert.deepEqual(offList('@container (max-width: 431px) {'), []);
  assert.deepEqual(offList('@media (max-width: 431px) { /* widths-ok: the pill leaves the bar here */'), []);
});
