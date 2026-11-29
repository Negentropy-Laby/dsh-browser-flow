/** Consumed interface of the Cordis Host artifacts in qualification fixtures. */
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type {HostContext} from '../../src/index.ts'
import type {ToolDefinition} from '../../src/tools.ts'
import type {SubprocessPort} from '../../src/graph/protocol.ts'
import type {LocalSkill} from '../../src/task-definitions.ts'
export interface PluginHandle extends PromiseLike<void> {dispose():Promise<void>}
export interface HostRuntime extends HostContext {
 provide(name:string,value:unknown):void
 plugin(plugin:unknown,config?:object):PluginHandle
 fiber:{dispose():Promise<void>}
 tools: {register(definition:ToolDefinition):()=>void;get(name:string):ToolDefinition|undefined} & ToolListing
 skills?: {register(skill:LocalSkill):()=>void;get(name:string):Promise<LocalSkill|undefined>}
 subprocess:SubprocessPort
}

type ToolList = readonly {name: string; description: string}[]
type ToolListing = {schemas(): ToolList} | {getAll(): ToolList}

/** A Host with selectable roots uses the same native registry as its base profile. */
export async function mountToolRegistry(root: HostRuntime, checkout: string): Promise<void> {
  if ('setRoot' in root.tools) {
    const entry = join(checkout, 'packages/core/tool-registry-native/lib/index.js')
    await root.plugin(await import(pathToFileURL(entry).href))
  }
}

/** Read the visible registrations from either supported tool service. */
export function registeredTools(tools: ToolListing): ToolList {
  return 'getAll' in tools ? tools.getAll() : tools.schemas()
}
