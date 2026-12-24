// Тонкая обёртка над IndexedDB: одна база, хранилища записей и служебных значений.
const DB_NAME = 'mayak'
const VERSION = 1

let dbPromise: Promise<IDBDatabase | null> | undefined

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export function openDb(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    const r = indexedDB.open(DB_NAME, VERSION)
    r.onupgradeneeded = () => {
      const db = r.result
      if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => resolve(null)
    r.onblocked = () => resolve(null)
  })
  return dbPromise
}

export async function readAll<T>(store: 'records'): Promise<T[]> {
  const db = await openDb()
  if (!db) return []
  return req(db.transaction(store).objectStore(store).getAll() as IDBRequest<T[]>)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await openDb()
  if (!db) return undefined
  return req(db.transaction('meta').objectStore('meta').get(key) as IDBRequest<T | undefined>)
}

/** Записи и служебные значения одной транзакцией: запись и очередь отправки не расходятся. */
export async function write(records: unknown[], meta: Record<string, unknown> = {}): Promise<void> {
  const db = await openDb()
  if (!db) return
  const tx = db.transaction(['records', 'meta'], 'readwrite')
  const rs = tx.objectStore('records')
  for (const r of records) rs.put(r)
  const ms = tx.objectStore('meta')
  for (const [k, v] of Object.entries(meta)) ms.put(v, k)
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function clearAll(): Promise<void> {
  const db = await openDb()
  if (!db) return
  const tx = db.transaction(['records', 'meta'], 'readwrite')
  tx.objectStore('records').clear()
  tx.objectStore('meta').clear()
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve()
  })
}
