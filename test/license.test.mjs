// Copyright 2026 Nexterday
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('every code file names its copyright holder and licence', async () => {
  for (const folder of ['src', 'test', 'demo']) {
    for (const name of await readdir(new URL(`../${folder}/`, import.meta.url))) {
      if (!/\.(m?js|html)$/.test(name)) continue;
      const head = (await readFile(new URL(`../${folder}/${name}`, import.meta.url), 'utf8')).slice(0, 200);
      assert.match(head, /Copyright 2026 Nexterday[\s\S]*SPDX-License-Identifier: Apache-2\.0/, `${folder}/${name}`);
    }
  }
});
