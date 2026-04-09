const Student = require('../models/Student');
const LocationLog = require('../models/LocationLog');
const { LOCATIONS } = require('../config/locations');

let ioInstance = null;
let currentAlerts = []; // Store active alerts

// Helper to get capacity
const getLocationCapacity = (id) => {
  const loc = LOCATIONS.find(l => l.id === id);
  return loc && loc.capacity ? loc.capacity : 50; // default 50
};

const getLocationName = (id) => {
  const loc = LOCATIONS.find(l => l.id === id);
  return loc ? loc.name : id;
}

// ─── Intelligent Simulation Logic ────────────────────────────────────────────

async function seedStudents() {
  const count = await Student.countDocuments();
  if (count === 0) {
    console.log("🌱 Seeding Atlas Database with 1000 students...");
    const depts = ["Mechanical", "Electrical", "Computer Science", "IT", "E&TC", "AIDS"];
    const newStudents = [];
    
    for (let i = 1; i <= 1000; i++) {
      newStudents.push({
        rfid: `RFID-${i.toString().padStart(4, '0')}`,
        name: `Student ${i}`,
        department: depts[Math.floor(Math.random() * depts.length)],
        year: Math.floor(Math.random() * 4) + 1,
        currentLocationId: LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)].id
      });
    }
    
    // Batch insert
    await Student.insertMany(newStudents);
    console.log(`✅ Seeded ${newStudents.length} students into MongoDB.`);
  } else {
    console.log(`ℹ️ Database already has ${count} students. (Target: 1000)`);
    // Scale up if necessary
    if (count < 1000) {
       console.log("Scaling up to 1000...");
       const depts = ["Mechanical", "Electrical", "Computer Science", "IT", "E&TC", "AIDS"];
       const extraStudents = [];
       for (let i = count + 1; i <= 1000; i++) {
          extraStudents.push({
            rfid: `RFID-${i.toString().padStart(4, '0')}`,
            name: `Student ${i}`,
            department: depts[Math.floor(Math.random() * depts.length)],
            year: Math.floor(Math.random() * 4) + 1,
            currentLocationId: LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)].id
          });
       }
       if (extraStudents.length > 0) await Student.insertMany(extraStudents);
    }
  }
}

// Behavior engine to move students organically
async function simulateOrganicMovement() {
  try {
    const students = await Student.find({}, '_id currentLocationId department');
    const bulkStudentUpdates = [];
    const logsToCreate = [];

    // Grouping locations for behavior
    const canteens = LOCATIONS.filter(l => l.type === 'Canteen').map(l => l.id);
    const labs = LOCATIONS.filter(l => l.type.includes('Lab')).map(l => l.id);
    const classes = LOCATIONS.filter(l => l.type === 'Classroom').map(l => l.id);

    // Simulate "Period Change" rush vs "During Class" stillness
    // We'll fake a time cycle by using Date seconds
    const sec = new Date().getSeconds();
    const isRushHour = sec > 45; // Last 15 seconds of a minute is "bell rang, mass movement"

    let movedCount = 0;

    for (const student of students) {
      // Base chance to move
      let chance = isRushHour ? 0.6 : 0.05; 
      
      if (Math.random() < chance) {
        let newLocationId;
        
        // Behavioral routing
        const routeRoll = Math.random();
        if (routeRoll < 0.3) {
           // Go to a classroom belonging to their department or general
           const validClasses = LOCATIONS.filter(l => 
             l.type === 'Classroom' && (l.department === student.department || l.department === 'General')
           );
           newLocationId = validClasses[Math.floor(Math.random() * validClasses.length)].id;
        } else if (routeRoll < 0.6) {
           // Go to a lab
           const validLabs = LOCATIONS.filter(l => 
             l.type.includes('Lab') && (l.department === student.department || l.department === 'General')
           );
           if (validLabs.length > 0) {
               newLocationId = validLabs[Math.floor(Math.random() * validLabs.length)].id;
           }
        } else if (routeRoll < 0.8) {
           // Go to canteen / activity center
           newLocationId = canteens.length > 0 ? canteens[Math.floor(Math.random() * canteens.length)] : LOCATIONS[0].id;
        } else {
           // Wander randomly
           newLocationId = LOCATIONS[Math.floor(Math.random() * LOCATIONS.length)].id;
        }

        // Apply
        if (newLocationId) {
            bulkStudentUpdates.push({
                updateOne: {
                    filter: { _id: student._id },
                    update: { $set: { currentLocationId: newLocationId, lastSeen: new Date() } }
                }
            });
            logsToCreate.push({ studentId: student._id, locationId: newLocationId });
            movedCount++;
        }
      }
    }

    if (bulkStudentUpdates.length > 0) {
      await Student.bulkWrite(bulkStudentUpdates);
      await LocationLog.insertMany(logsToCreate);
      
      console.log(`🔄 Simulated shift: ${movedCount} students relocated. (RushHour: ${isRushHour})`);
      if (ioInstance) {
          analyzeAnomaliesAndBroadcast();
      }
    }

  } catch (err) {
    console.error("Simulation engine failed:", err);
  }
}

// ─── AI Anomaly Detection Engine ─────────────────────────────────────────────

async function analyzeAnomaliesAndBroadcast() {
  try {
    const distribution = await Student.aggregate([
      { $match: { currentLocationId: { $ne: null } } },
      { $group: { _id: "$currentLocationId", count: { $sum: 1 } } }
    ]);
    
    const occupancyData = {};
    const alerts = [];
    
    distribution.forEach(d => {
      const locId = d._id;
      const count = d.count;
      occupancyData[locId] = count;
      
      const locConfig = LOCATIONS.find(l => l.id === locId);
      if (!locConfig) return;
      
      // Detection 1: Overcrowding / Stampede Risk (120% Capacity)
      if (count > locConfig.capacity * 1.2) {
        alerts.push({
          id: `alert_${Date.now()}_${locId}`,
          type: 'OVERCROWDING',
          severity: 'critical',
          location: locConfig.name,
          message: `URGENT: ${count} students in capacity of ${locConfig.capacity}. Risk of fire-code violation.`
        });
      }
      
      // Detection 2: Mass Bunking (Activity center / Canteen spikes during class focus)
      if ((locConfig.type === 'Canteen' || locConfig.id === 'activity_ctr') && count > 150) {
          alerts.push({
             id: `alert_bunk_${Date.now()}`,
             type: 'MASS_GATHERING',
             severity: 'warning',
             location: locConfig.name,
             message: `Unusual spike detected: ${count} students gathered outside academic areas.`
          });
      }
    });
    
    // Maintain top 5 fresh alerts
    currentAlerts = alerts.slice(0, 5);

    // Broadcast mapping & alerts
    ioInstance.emit('occupancy_update', occupancyData);
    ioInstance.emit('intelligence_alerts', currentAlerts);
    
  } catch (error) {
    console.error("Error heavily analyzing data:", error);
  }
}

function broadcastOccupancy(io) {
  analyzeAnomaliesAndBroadcast();
}

function broadcastAlerts(io) {
    io.emit('intelligence_alerts', currentAlerts);
}

function getCurrentAlerts() {
    return currentAlerts;
}

// ─── Lifespan ────────────────────────────────────────────────────────────────
function startSimulator(io) {
  ioInstance = io;
  seedStudents().then(() => {
    console.log("⏳ Intelligence Engine Active - Organic simulation running...");
    
    // Run movement mechanics every 3 seconds for active visual feedback
    setInterval(simulateOrganicMovement, 3000); 
    
    setTimeout(() => analyzeAnomaliesAndBroadcast(), 2000);
  });
}

module.exports = { startSimulator, broadcastOccupancy, broadcastAlerts, getCurrentAlerts };
