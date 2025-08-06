import React, { useState } from 'react';
import PermissionsHandler from './PermissionsHandler';
import RecordingControls from './RecordingControls';
import TranscriptionDisplay from './TranscriptionDisplay';
import SettingsPanel from './SettingsPanel';
import StatusIndicator from './StatusIndicator';
import StatsDisplay from './StatsDisplay';
import { useAudio } from '../context/AudioContext';
import { useTranscription } from '../context/TranscriptionContext';
import './MainInterface.css';

const MainInterface = () => {
  const [activeTab, setActiveTab] = useState('transcription');
  const { permissionStatus } = useAudio();
  const { isInitialized } = useTranscription();

  const tabs = [
    { id: 'transcription', label: 'Transcription', icon: '🎙️' },
    { id: 'settings', label: 'Settings', icon: '⚙️' },
    { id: 'stats', label: 'Statistics', icon: '📊' }
  ];

  return (
    <div className="main-interface">
      {/* Status Bar */}
      <div className="status-bar">
        <StatusIndicator />
        {permissionStatus === 'denied' && (
          <div className="permission-warning">
            <span className="warning-icon">⚠️</span>
            Microphone access required
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="interface-content">
        {permissionStatus === 'denied' ? (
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
      {!isInitialized && permissionStatus !== 'denied' && (
        <div className="initialization-overlay">
          <div className="initialization-content">
            <div className="loading-spinner"></div>
            <h3>Initializing Speech Recognition Engine</h3>
            <p>Loading models and setting up audio processing...</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default MainInterface;