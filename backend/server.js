require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const { startSimulator, broadcastOccupancy, broadcastAlerts } = require('./src/services/simulator');
const Student = require('./src/models/Student');
const LocationLog = require('./src/models/LocationLog');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", 
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// ─── Database ────────────────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://sanketyeul_db_user:sanket@cluster0.mdjw9e5.mongodb.net/campus_intelligence?retryWrites=true&w=majority';

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('✅ Connected to Local MongoDB (Compass)');
    // Start simulator only after DB connection
    startSimulator(io);
  })
  .catch((err) => console.error('❌ MongoDB Connection Error:', err));

// ─── REST Endpoints ──────────────────────────────────────────────────────────

app.get('/api/location/distribution', async (req, res) => {
  try {
    const distribution = await Student.aggregate([
      { $match: { currentLocationId: { $ne: null } } },
      { $group: { _id: "$currentLocationId", count: { $sum: 1 } } }
    ]);
    
    const occupancyData = {};
    distribution.forEach(d => { occupancyData[d._id] = d.count; });
    res.json({ success: true, data: occupancyData });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// For simulated hardware testing
app.post('/api/location/update', async (req, res) => {
  try {
    const { rfid, locationId } = req.body;
    
    const student = await Student.findOne({ rfid });
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    
    student.currentLocationId = locationId;
    student.lastSeen = new Date();
    await student.save();
    
    await LocationLog.create({
      studentId: student._id,
      locationId: locationId
    });

    broadcastOccupancy(io);
    res.json({ success: true, message: 'Location updated', data: student });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── AI Intelligence Endpoint ────────────────────────────────────────────────
const { askCampusIntelligence } = require('./src/services/aiService');
const { getCurrentAlerts } = require('./src/services/simulator');

app.post('/api/ai/ask', async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: "Missing question" });

    const alerts = getCurrentAlerts();
    const answer = await askCampusIntelligence(question, alerts);
    
    res.json({ success: true, answer });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── Authentication Endpoints ──────────────────────────────────────────────
const User = require('./src/models/User');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'campus_intelligence_ultra_secure_secret_key_2026';

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, role, firstName, lastName } = req.body;
    
    const validRoles = ['admin', 'teacher', 'student', 'parent'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ success: false, message: `Invalid role. Must be one of: ${validRoles.join(', ')}` });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ success: false, message: 'Email already exists' });

    const user = await User.create({ email, password, role, firstName, lastName });
    
    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

    res.status(201).json({ success: true, message: `${role} account created successfully`, token, user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: 'Please provide email and password' });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

    res.status(200).json({ success: true, message: 'Logged in successfully', token, user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Middleware array pattern for quick route protection
const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) return res.status(401).json({ success: false, message: 'Not authorized to access this route' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = await User.findById(decoded.id);
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Token is invalid or expired' });
  }
};

app.get('/api/auth/me', protect, (req, res) => {
  res.status(200).json({ success: true, user: req.user });
});

app.post('/api/auth/logout', (req, res) => {
  // In a stateless JWT architectrue, logout is primarily a frontend clear action. 
  // We send a success to let the client perform a redirect seamlessly.
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});

// ─── Socket.IO ───────────────────────────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);
  
  // Send initial data
  broadcastOccupancy(io);
  broadcastAlerts(io);
  
  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// ─── Start Server ────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`\n================================`);
  console.log(`🚀 C.M.I.S Engine Live on Port ${PORT}`);
  console.log(`================================\n`);
});
