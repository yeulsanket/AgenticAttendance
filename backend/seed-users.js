async function seed() {
  const usersToCreate = [
    {
      email: 'admin@college.edu',
      password: 'password123',
      role: 'admin',
      firstName: 'System',
      lastName: 'Admin'
    },
    {
      email: 'teacher@college.edu',
      password: 'password123',
      role: 'teacher',
      firstName: 'John',
      lastName: 'Smith'
    },
    {
      email: 'parent@college.edu',
      password: 'password123',
      role: 'parent',
      firstName: 'Mary',
      lastName: 'Johnson'
    },
    {
      email: 'student@college.edu',
      password: 'password123',
      role: 'student',
      firstName: 'Alex',
      lastName: 'Johnson'
    }
  ];

  for (const user of usersToCreate) {
    try {
      const response = await fetch('http://localhost:5000/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(user)
      });
      const data = await response.json();
      if (data.success) {
        console.log(`✅ Created ${user.role}: ${user.email} (Password: password123)`);
      } else {
        console.log(`⚠️ Failed to create ${user.role}: ${data.message || data.error}`);
      }
    } catch (error) {
      console.log(`❌ Error creating ${user.role}: ${error.message}`);
    }
  }
}

seed();
