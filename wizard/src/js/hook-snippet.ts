/** The snippet the wizard prints when it does not edit the code (`--skip-code`). */
export function hookSnippet(key: string): string {
  return [
    "import { usePushNotifications } from '@espresso-notify/react-native/hooks'",
    '',
    'export function PushSetup() {',
    '  const { userId } = useAuth() // your own auth context',
    '',
    '  usePushNotifications({',
    `    projectId: '${key}', // the public key of your project`,
    '    externalId: userId, // null while nobody is logged in',
    '  })',
    '',
    '  return null',
    '}',
  ].join('\n');
}
