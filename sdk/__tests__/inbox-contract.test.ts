/**
 * @jest-environment node
 */
// feature: inbox.api
//
// The shared inbox scenario (sdk-core/__tests__/contract-fixture.ts) on the React Native client: a fake server written from the contract, which also records
// what a request does that the contract does not allow. The same cases run on the web client.
import { defineInboxScenario } from '../../sdk-core/__tests__/contract-fixture'
import { boot } from './helpers/inboxClient'

defineInboxScenario('the React Native SDK', {
  async start(server, provider) {
    const b = boot({ provider, handler: (call) => server.handler(call) })
    return {
      inbox: b.client.inbox,
      signIn: (user) => b.client.devices.identify({ externalId: user }, 'ExponentPushToken[inbox]'),
      signOut: () => b.client.devices.unregister(),
      stop: () => jest.restoreAllMocks(),
    }
  },
})
