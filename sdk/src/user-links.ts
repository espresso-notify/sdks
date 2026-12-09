/**
 * What the client keeps for a switch of user (native-parity NPA-57, NPA-58): two small values in its `KeyStore`.
 *
 *  - The LINKED USER: a fingerprint (a hash of the project id and the external id, never the id) of the user the device
 *    is linked to, so that a switch is still detected after a cold start or on a new client.
 *  - The UNLINK MARK: the push tokens that may still be linked to a previous user on the server, and nothing else. It is
 *    written ahead when a switch starts, so a process killed at any point of the switch still finds it.
 *
 * A write the store refuses is kept in memory for this client, which then reads it from there. With a `MemoryKeyStore`
 * both values live as long as the client. Nothing here throws.
 */
import { hashText } from './registration'

/** The part of a `KeyStore` this module needs. */
export interface UserLinkStore {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem?(key: string): Promise<void>
}

export class UserLinks {
  /** The values the store did not take: read from here until a write lands. An empty text is a removed value. */
  private readonly _unsaved = new Map<string, string>()
  private _chain: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly _store: UserLinkStore | null,
    private readonly _markKey: string,
    private readonly _linkedKey: string,
    private readonly _projectId: string,
  ) {}

  fingerprint(externalId: string): string {
    return hashText(JSON.stringify([this._projectId, externalId]))
  }

  /** The fingerprint of the linked user, or null when none is kept. */
  async linked(): Promise<string | null> {
    return (await this._serial(() => this._read(this._linkedKey))) || null
  }

  remember(externalId: string): Promise<void> {
    return this._serial(() => this._write(this._linkedKey, this.fingerprint(externalId)))
  }

  forget(): Promise<void> {
    return this._serial(() => this._write(this._linkedKey, ''))
  }

  /** The marked push tokens, in the order they were marked; empty while there is no mark. */
  marked(): Promise<string[]> {
    return this._serial(() => this._tokens())
  }

  /** Marks the tokens; an empty one is left out and a marked one is not added twice. */
  mark(tokens: Array<string | undefined>): Promise<void> {
    return this._serial(async () => {
      const current = await this._tokens()
      const next = [...current]
      for (const token of tokens) if (token && !next.includes(token)) next.push(token)
      if (next.length > current.length) await this._write(this._markKey, JSON.stringify(next))
    })
  }

  /** Ends the mark of one token. */
  unmark(token: string): Promise<void> {
    return this._serial(async () => {
      const current = await this._tokens()
      if (!current.includes(token)) return
      const next = current.filter((t) => t !== token)
      await this._write(this._markKey, next.length > 0 ? JSON.stringify(next) : '')
    })
  }

  /** Ends the whole mark: the server confirmed the erase of the device. */
  clearMark(): Promise<void> {
    return this._serial(() => this._write(this._markKey, ''))
  }

  private async _tokens(): Promise<string[]> {
    try {
      const list: unknown = JSON.parse((await this._read(this._markKey)) || '[]')
      return Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string' && t !== '') : []
    } catch {
      return []
    }
  }

  private async _read(key: string): Promise<string> {
    const unsaved = this._unsaved.get(key)
    if (unsaved !== undefined) return unsaved
    try {
      return (await this._store?.getItem(key)) || ''
    } catch {
      return ''
    }
  }

  private async _write(key: string, value: string): Promise<void> {
    try {
      if (!this._store) throw new Error('no store')
      if (value) await this._store.setItem(key, value)
      else if (await this._store.getItem(key)) {
        if (typeof this._store.removeItem === 'function') await this._store.removeItem(key)
        else await this._store.setItem(key, '')
      }
      this._unsaved.delete(key)
    } catch {
      this._unsaved.set(key, value)
    }
  }

  private _serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this._chain.then(fn, fn)
    this._chain = run.then(() => undefined, () => undefined)
    return run
  }
}
