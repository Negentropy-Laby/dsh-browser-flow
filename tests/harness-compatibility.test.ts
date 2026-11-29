import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { supportedHarnessVersion } from './helpers/harness-target.ts'

const checkout = process.env.DSH_CHECKOUT ?? fileURLToPath(new URL('../../deepseek-harness', import.meta.url))
const built = existsSync(join(checkout, 'packages/boot/app-boot/lib/index.js'))

test('the Harness installer admits the supported release lines and refuses adjacent prereleases', {
  skip: built || process.env.DSH_CHECKOUT ? false : 'Set DSH_CHECKOUT to a built Harness to run its installer compatibility check',
}, async () => {
  for (const version of ['0.2.1-rc.2', '0.2.1', '0.2.2-rc.5', '0.2.3-alpha.3', '0.2.3']) {
    assert.equal(await supportedHarnessVersion(checkout, version), version)
  }
  for (const version of ['0.2.1-rc.1', '0.2.4-0', '0.2.4-alpha.1', '0.2.4', '0.3.0']) {
    await assert.rejects(supportedHarnessVersion(checkout, version), /engines\.dsh/)
  }
})
