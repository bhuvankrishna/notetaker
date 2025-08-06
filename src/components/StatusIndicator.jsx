import React from 'react';
import { useAudio } from '../context/AudioContext';
import { useTranscription } from '../context/TranscriptionContext';
import './StatusIndicator.css';

const StatusIndicator = () => {
  const { 
    isCapturing, 
    permissionStatus, 
    audioLevel,
    error: audioError 
  } = useAudio();
  
  const { 
    isInitialized,
    isRunning,
    isProcessing,
    error: transcriptionError
  } = useTranscription();

  const getOverallStatus = () => {
    if (audioError || transcriptionError) {
      return {
        status: 'error',
        text: 'Error',
        description: audioError || transcriptionError,
        color: 'error'
      };
    }
    
    if (permissionStatus === 'denied') {
      return {
        status: 'permission-denied',
        text: 'No Permission',
        description: 'Microphone access denied',
        color: 'error'
      };
    }
    
    if (!isInitialized) {
      return {
        status: 'initializing',
        text: 'Initializing',
        description: 'Loading speech recognition engine...',
        color: 'warning'
      };
    }
    
    if (isCapturing && isRunning) {
      return {
        status: 'recording',
        text: 'Recording',
        description: 'Listening and transcribing speech',
        color: 'success'
      };
    }
    
    if (isProcessing) {
      return {
        status: 'processing',
        text: 'Processing',
        description: 'Transcribing audio...',
        color: 'processing'
      };
    }
    
    if (permissionStatus === 'granted' && isInitialized) {
      return {
        status: 'ready',
        text: 'Ready',
        description: 'Ready to start recording',
        color: 'ready'
      };
    }
    
    return {
      status: 'checking',
      text: 'Checking',
      description: 'Checking system status...',
      color: 'neutral'
    };
  };

  const statusInfo = getOverallStatus();

  return (
    <div className="status-indicator">
      <div className={`status-dot ${statusInfo.color}`}>
        {statusInfo.status === 'recording' && (
          <div 
            className="audio-level-indicator"
            style={{ 
              transform: `scale(${1 + audioLevel * 0.5})`,
              opacity: 0.7 + audioLevel * 0.3
            }}
          />
        )}
        {statusInfo.status === 'initializing' && (
          <div className="loading-ring" />
        )}
      </div>
      
      <div className="status-text">
        <div className="status-title">{statusInfo.text}</div>
        <div className="status-description">{statusInfo.description}</div>
      </div>

      {/* Additional status indicators */}
      <div className="status-badges">
        {isInitialized && (
          <div className="status-badge engine" title="Speech engine ready">
            🧠
          </div>
        )}
        
        {permissionStatus === 'granted' && (
          <div className="status-badge microphone" title="Microphone access granted">
            🎤
          </div>
        )}
        
        {isCapturing && (
          <div className="status-badge recording" title="Audio capture active">
            📡
          </div>
        )}
        
        {isProcessing && (
          <div className="status-badge processing" title="Processing audio">
            ⚡
          </div>
        )}
      </div>
    </div>
  );
};

export default StatusIndicator;