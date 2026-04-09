import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import Dashboard from './components/Dashboard';
import Login from './components/Login';
import { Maximize, Minimize, LogOut } from 'lucide-react';
import './App.css';

// Protected Route Component
const PrivateRoute = ({ children }) => {
  const token = localStorage.getItem('cmis_token');
  return token ? children : <Navigate to="/" />;
};

function MainApp() {
  const [activeTab, setActiveTab] = useState('3d'); // '3d' or '2d'
  const [isFullscreen, setIsFullscreen] = useState(false);
  const navigate = useNavigate();

  // Load User details
  const user = JSON.parse(localStorage.getItem('cmis_user') || '{}');

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('cmis_token');
    localStorage.removeItem('cmis_user');
    navigate('/');
  };

  return (
    <div className="app-container">
      {/* Background Gradient */}
      <div className="bg-gradient"></div>

      {/* Top Navbar / Tab Navigation */}
      <nav className="top-nav glass-panel">
        <div className="nav-brand">
          <h1>P.E.S. Modern College</h1>
          <span className="subtitle">Campus Movement Intelligence System</span>
        </div>
        <div className="nav-tabs">
          <button 
            className={`tab-btn ${activeTab === '3d' ? 'active' : ''}`}
            onClick={() => setActiveTab('3d')}
          >
            🏢 3D Building Campus
          </button>
          <button 
            className={`tab-btn ${activeTab === '2d' ? 'active' : ''}`}
            onClick={() => setActiveTab('2d')}
          >
            📊 2D Floor Plan Analytics
          </button>
          
          <div className="nav-divider"></div>
          
          <div className="user-profile-badge">
            {user.firstName} ({user.role})
          </div>

          <button 
            className="tab-btn fullscreen-btn"
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>

          <button 
            className="tab-btn logout-btn"
            onClick={handleLogout}
            title="Logout"
            style={{ borderColor: 'var(--status-red)', color: 'var(--status-red)' }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </nav>
      
      {/* Main Content Area */}
      <main className="main-content">
        {activeTab === '3d' ? (
          <div className="full-view-container fade-in">
            {/* Embedded raw 3D HTML provided by user */}
            <iframe 
              src="/campus3d.html" 
              title="3D Campus View"
              className="three-iframe"
            />
          </div>
        ) : (
          <div className="dashboard-wrapper fade-in">
            {/* The React 2D analytics dashboard */}
            <div className="dashboard-container glass-panel full-width">
              <Dashboard />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route 
        path="/app" 
        element={
          <PrivateRoute>
            <MainApp />
          </PrivateRoute>
        } 
      />
    </Routes>
  );
}

export default App;
