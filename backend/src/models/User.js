const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    minlength: 6,
  },
  role: {
    type: String,
    enum: ['admin', 'teacher', 'student', 'parent'],
    required: true,
    default: 'student'
  },
  firstName: {
    type: String,
    required: true,
    trim: true,
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
  },
  // Relational references
  studentProfileId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student', // Links to physical Student simulation/rfid data
    required: false
  },
  childrenIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student', // For 'parent' role to view child's attendance
  }],
}, { timestamps: true });

// Pre-save middleware to hash password before storing
userSchema.pre('save', async function() {
  // Only hash the password if it has been modified (or is new)
  if (!this.isModified('password')) return;
  
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method to verify password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Remove password when converting to JSON (e.g. returning to client)
userSchema.set('toJSON', {
  transform: (doc, ret, options) => {
    delete ret.password;
    return ret;
  }
});

module.exports = mongoose.model('User', userSchema);
