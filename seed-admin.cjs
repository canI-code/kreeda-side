const { MongoClient } = require('mongodb');
const crypto = require('crypto');

async function seedAdmin() {
  const uri = 'mongodb+srv://athleteQ:6COjlf0VdeSIwNdt@athlete.0tra98s.mongodb.net/?appName=athlete';
  const client = new MongoClient(uri);

  const email = 'admin@kreeda.local';
  const password = 'Admin@123';
  const hash = crypto.createHash('sha256').update(password).digest('hex');
  const id = crypto.randomUUID();

  try {
    await client.connect();
    const db = client.db('kreeda');
    const users = db.collection('users');
    const existing = await users.findOne({ email });

    if (existing) {
      await users.updateOne(
        { email },
        { $set: { password_hash: hash, is_admin: 1, display_name: 'Admin', username: 'admin' } }
      );
      console.log('Updated existing admin user');
    } else {
      await users.insertOne({
        id,
        email,
        password_hash: hash,
        username: 'admin',
        display_name: 'Admin',
        is_admin: 1,
        created_at: new Date().toISOString()
      });
      console.log('Inserted admin user');
    }
  } finally {
    await client.close();
  }
}

seedAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
