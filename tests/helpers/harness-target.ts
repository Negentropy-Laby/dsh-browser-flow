import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Validate the selected Host with the same version policy as its installer. */
export async function supportedHarnessVersion(checkout: string, version?: string): Promise<string> {
  const entry = join(checkout, 'packages/boot/app-boot/lib/index.js')
  const boot = await import(pathToFileURL(entry).href)
  const target: string = version ?? boot.getDshRuntimeVersion()
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const issue = boot.evaluatePluginCompatibility(manifest, {}, target)
  if (issue) throw new Error(boot.pluginCompatibilityWarning(issue))
  return target
}

/** Identify the clean source checkout used for a Host or Desktop qualification receipt. */
export async function qualificationTarget(checkout: string, desktopVersion?: string, git = 'git') {
  const version = await supportedHarnessVersion(checkout)
  if (desktopVersion !== undefined && desktopVersion !== version) {
    throw new Error(`Running Desktop ${desktopVersion} does not match checkout Harness ${version}`)
  }
  const query = (...args: string[]) => execFileSync(git, ['-C', checkout, ...args], { encoding: 'utf8' }).trim()
  if (query('status', '--porcelain', '-uno')) throw new Error('Qualification requires a clean tracked Harness checkout')
  return { version, commit: query('rev-parse', 'HEAD') }
}
