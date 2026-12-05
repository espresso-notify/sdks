import { StorageAdapter, StorageLike, createStorageAdapter } from '../storage'
import { scopeStorage, storageScope } from '../storage-scoped'

export const INBOX_NAMESPACE = 'espresso:inbox:v1'
export const INBOX_NAMES = ['cache', 'queue']

export interface InboxEraseOptions {
  /** The public key (`pk_...`) of the project. */
  projectKey: string
  /** The storage the inbox clients of the project were given. */
  storage: StorageAdapter
  /** External ids whose copy stays; absent: nobody's. */
  keep?: string[]
}

/** The people whose copy is in the storage, by project: what lets a process that never saw them find it. */
const indexKey = (projectKey: string): string => INBOX_NAMESPACE + ':' + encodeURIComponent(projectKey) + ':users'

// One change of an index at a time: each one reads the list and writes it back.
const turns = new Map<string, Promise<void>>()
function inTurn(key: string, run: () => Promise<void>): Promise<void> {
  const next = (turns.get(key) || Promise.resolve()).then(run)
  turns.set(key, next.catch(() => undefined))
  return next
}

async function readUsers(storage: StorageAdapter, key: string): Promise<string[]> {
  const raw = await storage.get(key)
  if (!raw) return []
  try {
    const list = JSON.parse(raw)
    return Array.isArray(list) ? list.filter((user): user is string => typeof user === 'string') : []
  } catch {
    return []
  }
}

/** Notes that the storage holds a copy for this person. */
export function rememberInboxUser(storage: StorageAdapter, projectKey: string, userId: string): Promise<void> {
  const key = indexKey(projectKey)
  return inTurn(key, async () => {
    const users = await readUsers(storage, key)
    if (users.indexOf(userId) < 0) await storage.set(key, JSON.stringify(users.concat(userId)))
  })
}

/**
 * Erases the stored inbox (the copy of the lists and the actions waiting offline) of every person of the project but the ones in `keep`, with or
 * without a client: the logout of an app that has none alive, also after a restart.
 */
export function eraseInboxStorage(options: InboxEraseOptions): Promise<void> {
  const { storage, projectKey } = options
  const keep = options.keep || []
  const key = indexKey(projectKey)
  return inTurn(key, async () => {
    const users = await readUsers(storage, key)
    const stay = users.filter((user) => keep.indexOf(user) >= 0)
    if (stay.length === users.length) return
    for (const user of users) if (keep.indexOf(user) < 0) await scopeStorage(storage, storageScope(INBOX_NAMESPACE, projectKey, user), INBOX_NAMES).clear()
    if (stay.length) await storage.set(key, JSON.stringify(stay))
    else await storage.remove(key)
  })
}

/** The erase for an SDK, over the storage of its platform: the people in `keep` stay, the empty entries of the list count for nobody. */
export function eraseDeviceInbox(like: StorageLike, projectKey: string, keep: Array<string | null | undefined> = []): Promise<void> {
  return eraseInboxStorage({ projectKey, storage: createStorageAdapter(like), keep: keep.filter((user): user is string => !!user) })
}
