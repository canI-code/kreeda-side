const { MongoClient } = require('mongodb')

async function clearDb() {
  const uri = "mongodb+srv://athleteQ:6COjlf0VdeSIwNdt@athlete.0tra98s.mongodb.net/?appName=athlete"
  const client = new MongoClient(uri)
  try {
    await client.connect()
    const db = client.db('kreeda')
    
    // get all collections
    const collections = await db.collections()
    for (let collection of collections) {
      await collection.deleteMany({})
      console.log(`Cleared collection: ${collection.collectionName}`)
    }
    console.log('Database successfully cleared!')
  } catch (err) {
    console.error('Error clearing database:', err)
  } finally {
    await client.close()
  }
}

clearDb()
