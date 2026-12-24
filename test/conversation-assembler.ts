import type { ConversationNodeAssembler as ConversationNodeAssemblerType } from '@deepseek-ai/dsh-client-ui-conversation/client'

let loadedConversationNodeAssembler: typeof ConversationNodeAssemblerType | undefined

/** The Host's own assembler, so a test feeds a session log through the code the page runs. */
export async function loadConversationNodeAssembler(): Promise<typeof ConversationNodeAssemblerType> {
  if (loadedConversationNodeAssembler !== undefined) return loadedConversationNodeAssembler
  let clientExports: { ConversationNodeAssembler?: typeof ConversationNodeAssemblerType } | undefined
  class EmptyService {}
  class EmptyContext {}
  class EmptySlotCore {}
  // The Host ships the assembler inside the conversation client bundle, whose
  // components touch React and the store while the module loads.
  const dependencies: Record<string, unknown> = {
    '@deepseek-ai/cordis': { Service: EmptyService, Context: EmptyContext },
    '@deepseek-ai/dsh-client-ui-slots': { SlotCore: EmptySlotCore },
    'react': await import('react'),
    'react-dom': await import('react-dom'),
    'react/jsx-runtime': await import('react/jsx-runtime'),
    '@deepseek-ai/dsh-client-store': await import('@deepseek-ai/dsh-client-store'),
    '@deepseek-ai/dsh-client-ui-primitives': await import('@deepseek-ai/dsh-client-ui-primitives'),
    // Host 0.2.3 builds its draft schema with zod while the module loads.
    'zod': await import('zod'),
  }
  Object.assign(globalThis, {
    window: {
      __ModuleLoader__: {
        load(definition: { factory(require: (id: string) => unknown): unknown }) {
          clientExports = definition.factory(id => dependencies[id]) as typeof clientExports
        },
      },
    },
  })
  await import('@deepseek-ai/dsh-client-ui-conversation/client')
  if (clientExports?.ConversationNodeAssembler === undefined) throw new Error('Conversation client did not export ConversationNodeAssembler')
  loadedConversationNodeAssembler = clientExports.ConversationNodeAssembler
  return loadedConversationNodeAssembler
}
