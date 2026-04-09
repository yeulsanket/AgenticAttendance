const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  rfid: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  department: { type: String, required: true },
  year: { type: Number, required: true },
  currentLocationId: { type: String, default: null }, // Maps to room id in locations.js
  lastSeen: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Student', studentSchema);
