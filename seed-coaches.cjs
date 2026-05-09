const { MongoClient } = require('mongodb');

async function seedCoaches() {
  const uri = 'mongodb+srv://athleteQ:6COjlf0VdeSIwNdt@athlete.0tra98s.mongodb.net/?appName=athlete';
  const client = new MongoClient(uri);

  const coaches = [
    {
      display_name: 'Riya Deshmukh',
      sport: 'athletics',
      sports: ['athletics'],
      city: 'Pune',
      state: 'Maharashtra',
      hourly_fee_inr: 800,
      rating: 4.8,
      verified: true,
      is_verified: 1,
      contact_email: 'riya.coach@example.com',
      bio: 'Middle-distance specialist. Builds aerobic base, race pace blocks, and season peaking cycles.'
    },
    {
      display_name: 'Kunal Mehta',
      sport: 'athletics',
      sports: ['athletics', 'badminton'],
      city: 'Ahmedabad',
      state: 'Gujarat',
      hourly_fee_inr: 650,
      rating: 4.6,
      verified: true,
      is_verified: 1,
      contact_email: 'kunal.coach@example.com',
      bio: 'Sprints and acceleration mechanics. Strong focus on technique, mobility, and injury prevention.'
    },
    {
      display_name: 'Anita Roy',
      sport: 'badminton',
      sports: ['badminton'],
      city: 'Kolkata',
      state: 'West Bengal',
      hourly_fee_inr: 700,
      rating: 4.7,
      verified: true,
      is_verified: 1,
      contact_email: 'anita.coach@example.com',
      bio: 'Footwork, smash power, and match strategy. Personal plans for club and state-level players.'
    },
    {
      display_name: 'Vivek Iyer',
      sport: 'table_tennis',
      sports: ['table_tennis'],
      city: 'Chennai',
      state: 'Tamil Nadu',
      hourly_fee_inr: 600,
      rating: 4.5,
      verified: true,
      is_verified: 1,
      contact_email: 'vivek.coach@example.com',
      bio: 'Spin control and rally endurance. Session plans for juniors and intermediates.'
    },
    {
      display_name: 'Sara Khan',
      sport: 'athletics',
      sports: ['athletics'],
      city: 'Delhi',
      state: 'Delhi',
      hourly_fee_inr: 900,
      rating: 4.9,
      verified: true,
      is_verified: 1,
      contact_email: 'sara.coach@example.com',
      bio: 'Marathon prep and long-run structure. Focus on nutrition, pacing, and recovery.'
    }
  ];

  try {
    await client.connect();
    const db = client.db('kreeda');
    const col = db.collection('coaches');

    await col.insertMany(coaches.map(c => ({
      ...c,
      created_at: new Date().toISOString()
    })));

    console.log('Inserted mock coaches:', coaches.length);
  } catch (err) {
    console.error('Seed failed:', err);
  } finally {
    await client.close();
  }
}

seedCoaches();
