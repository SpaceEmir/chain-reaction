'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../js/config.js');

const page = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');

test('every local file is loaded with the current version and exists', () => {
  const files = [...page.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map((match) => match[1]);
  assert.ok(files.length > 5);
  for (const file of files) {
    const [name, version] = file.split('?v=');
    assert.equal(version, globalThis.ChainReaction.config.VERSION, file);
    assert.ok(fs.existsSync(path.join(__dirname, '..', name)), file);
  }
});
