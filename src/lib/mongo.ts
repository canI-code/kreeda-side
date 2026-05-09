// MongoDB connection singleton for Kreeda.
// Uses the official mongodb driver with connection pooling.
import { MongoClient, Db, Collection, ObjectId } from 'mongodb'

const MONGO_URI = 'mongodb+srv://athleteQ:6COjlf0VdeSIwNdt@athlete.0tra98s.mongodb.net/?appName=athlete'
const DB_NAME = 'kreeda'

let _client: MongoClient | null = null
let _db: Db | null = null

export async function getDb(): Promise<Db> {
  if (_db) return _db
  _client = new MongoClient(MONGO_URI)
  await _client.connect()
  _db = _client.db(DB_NAME)
  return _db
}

// Helper to get a typed collection
export function col<T extends Record<string, any> = any>(db: Db, name: string): Collection<T> {
  return db.collection<T>(name)
}

// Re-export ObjectId for convenience
export { ObjectId }
export type { Db, Collection }
