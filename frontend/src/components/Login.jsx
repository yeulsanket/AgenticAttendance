import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Users, Activity } from 'lucide-react';
import './Login.css';

const Login = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const response = await fetch('http://localhost:5000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });
      
      const data = await response.json();
      
      if (data.success) {
        localStorage.setItem('cmis_token', data.token);
        localStorage.setItem('cmis_user', JSON.stringify(data.user));
        navigate('/app');
      } else {
        setError(data.message || 'Invalid credentials');
      }
    } catch (err) {
      setError('Cannot connect to authentication server');
    }
    
    setIsLoading(false);
  };

  return (
    <div className="login-container">
      {/* Background Orbs Match the App Theme */}
      <div className="bg-gradient"></div>
      
      <div className="login-box glass-panel">
        <div className="login-header">
          <div className="logo-icon"><Activity size={40} color="#0ea5e9" /></div>
          <h2>C.M.I.S. Nexus</h2>
          <p>Campus Movement Intelligence System</p>
        </div>
        
        {error && <div className="login-error">{error}</div>}
        
        <form onSubmit={handleSubmit} className="login-form">
          <div className="input-group">
            <Mail className="input-icon" size={18} />
            <input 
              type="email" 
              placeholder="System Email" 
              value={formData.email}
              onChange={(e) => setFormData({...formData, email: e.target.value})}
              required
            />
          </div>
          
          <div className="input-group">
            <Lock className="input-icon" size={18} />
            <input 
              type="password" 
              placeholder="Security Key (Password)" 
              value={formData.password}
              onChange={(e) => setFormData({...formData, password: e.target.value})}
              required
            />
          </div>
          
          <button type="submit" className="login-btn" disabled={isLoading}>
            {isLoading ? 'AUTHENTICATING...' : 'SECURE LOGIN'}
          </button>
        </form>
        
        <div className="login-footer">
          <Users size={14} /> Only authorized roles allowed.
        </div>
      </div>
    </div>
  );
};

export default Login;
