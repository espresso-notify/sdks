import type { ReactNode } from 'react'
import { InboxBellSheet, InboxProvider, InboxScreen } from '@espresso-notify/inbox-react-native'

// The inbox needs the identity token of the signed-in user. Your backend signs it; the app only asks for it.
async function fetchToken(path: string): Promise<string> {
  const reply = await fetch(`https://app.example.com/espresso/${path}`)
  if (!reply.ok) throw new Error('identity_token_unavailable')
  return ((await reply.json()) as { token: string }).token
}

const tokenSource = {
  get: () => fetchToken('identity-token'),
  renew: () => fetchToken('identity-token?renew=1'),
}

/** Put the provider once, high in the tree, and give it the user who is signed in (null when nobody is). */
export function InboxApp(props: { userId: string | null; children?: ReactNode }) {
  return (
    <InboxProvider baseUrl="https://api.espressonotify.com" projectKey="pk_live_example" tokenSource={tokenSource} userId={props.userId}>
      {props.children}
    </InboxProvider>
  )
}

/** The screen of the notifications: this is all that replaces your own list. */
export function NotificationsScreen() {
  return <InboxScreen onAction={(message) => console.log('open', message.data)} />
}

/** The bell for a header: it shows the badge and opens the inbox in a sheet. */
export function HeaderBell() {
  return <InboxBellSheet />
}
