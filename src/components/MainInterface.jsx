import React, { useState } from 'react';
import PermissionsHandler from './PermissionsHandler';
import RecordingControls from './RecordingControls';
import TranscriptionDisplay from './TranscriptionDisplay';
import SettingsPanel from './SettingsPanel';
import StatusIndicator from './StatusIndicator';
import StatsDisplay from './StatsDisplay';
import WASMDebugPanel from './WASMDebugPanel';
import { useAudio } from '../context/AudioContext';
import { useTranscription } from '../context/TranscriptionContext';
import './MainInterface.css';

const MainInterface = () => {
  const [activeTab, setActiveTab] = useState('transcription');
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const { permissionStatus } = useAudio();
  const { isInitialized, transcriptionEngine } = useTranscription();

  const tabs = [
    { id: 'transcription', label: 'Transcription', icon: '🎙️' },
    { id: 'settings', label: 'Settings', icon: '⚙️' },
    { id: 'stats', label: 'Statistics', icon: '📊' }
  ];

  // Show debug panel by default if WASM initialization fails
  React.useEffect(() => {
    if (!isInitialized && permissionStatus === 'granted') {
      // Show debug panel after 10 seconds if still not initialized
      const timer = setTimeout(() => {
        setShowDebugPanel(true);
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [isInitialized, permissionStatus]);

  return (
    <div className="main-interface">
      {/* Status Bar */}
      <div className="status-bar">
        <StatusIndicator />
        {(permissionStatus === 'denied' || permissionStatus === 'prompt') && (
          <div className="permission-warning">
            <span className="warning-icon">⚠️</span>
            Microphone access required
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="interface-content">
        {(permissionStatus === 'denied' || permissionStatus === 'prompt') ? (
          <PermissionsHandler />
        ) : (
          <>
            {/* Tab Navigation */}
            <nav className="tab-navigation">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <span className="tab-icon">{tab.icon}</span>
                  <span className="tab-label">{tab.label}</span>
                </button>
              ))}
            </nav>

            {/* Tab Content */}
            <div className="tab-content">
              {activeTab === 'transcription' && (
                <div className="transcription-tab">
                  <RecordingControls />
                  <TranscriptionDisplay />
                </div>
              )}
              
              {activeTab === 'settings' && (
                <div className="settings-tab">
                  <SettingsPanel />
                </div>
              )}
              
              {activeTab === 'stats' && (
                <div className="stats-tab">
                  <StatsDisplay />
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Initialization Status */}
      {!isInitialized && permissionStatus === 'granted' && (
        <div className="initialization-overlay">
          <div className="initialization-content">
            <div className="loading-spinner"></div>
            <h3>Initializing Speech Recognition Engine</h3>
            <p>Loading models and setting up audio processing...</p>
            {!isInitialized && (
              <button
                onClick={() => setShowDebugPanel(!showDebugPanel)}
                className="debug-button"
                style={{
                  marginTop: '1rem',
                  padding: '0.5rem 1rem',
                  backgroundColor: '#4f46e5',
                  color: 'white',
                  border: 'none',
                  borderRadius: '0.5rem',
                  cursor: 'pointer'
                }}
              >
                {showDebugPanel ? 'Hide Debug Panel' : 'Show Debug Panel'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Debug Panel */}
      <WASMDebugPanel 
        transcriptionEngine={transcriptionEngine}
        isVisible={showDebugPanel}
      />

      {/* Debug Toggle Button (always available) */}
      {permissionStatus === 'granted' && (
        <button
          onClick={() => setShowDebugPanel(!showDebugPanel)}
          className="fixed top-4 right-4 z-40 p-2 bg-gray-800 text-white rounded-lg shadow-lg hover:bg-gray-700"
          title="Toggle WASM Debug Panel"
        >
          🔧
        </button>
      )}
    </div>
  );
};

export default MainInterface;