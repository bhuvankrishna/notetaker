import React, { useState, useEffect } from 'react';
import { useAudio } from '../context/AudioContext';
import { useTranscription } from '../context/TranscriptionContext';
import './RecordingControls.css';

const RecordingControls = () => {
  const { 
    isCapturing, 
    permissionStatus, 
    startCapture, 
    stopCapture, 
    audioLevel, 
    error: audioError 
  } = useAudio();
  
  const { 
    isInitialized,
    isRunning,
    startTranscription,
    stopTranscription,
    error: transcriptionError
  } = useTranscription();

  const [recordingDuration, setRecordingDuration] = useState(0);
  const [recordingStartTime, setRecordingStartTime] = useState(null);

  // Update recording duration
  useEffect(() => {
    let interval = null;
    
    if (isCapturing && recordingStartTime) {
      interval = setInterval(() => {
        setRecordingDuration(Date.now() - recordingStartTime);
      }, 1000);
    } else {
      setRecordingDuration(0);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isCapturing, recordingStartTime]);

  const handleStartRecording = async () => {
    try {
      await startCapture();
      await startTranscription();
      setRecordingStartTime(Date.now());
    } catch (error) {
      console.error('Failed to start recording:', error);
    }
  };

  const handleStopRecording = async () => {
    try {
      await stopCapture();
      await stopTranscription();
      setRecordingStartTime(null);
    } catch (error) {
      console.error('Failed to stop recording:', error);
    }
  };

  const formatDuration = (ms) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const canStartRecording = permissionStatus === 'granted' && isInitialized && !isCapturing;
  const canStopRecording = isCapturing;
  const error = audioError || transcriptionError;

  return (
    <div className="recording-controls">
      {/* Main Recording Button */}
      <div className="recording-button-container">
        <button
          className={`recording-button ${isCapturing ? 'recording' : 'stopped'}`}
          onClick={isCapturing ? handleStopRecording : handleStartRecording}
          disabled={!canStartRecording && !canStopRecording}
          aria-label={isCapturing ? 'Stop recording' : 'Start recording'}
        >
          <div className="recording-button-content">
            <div className="recording-icon">
              {isCapturing ? '⏹️' : '🎤'}
            </div>
            <div className="recording-text">
              {isCapturing ? 'Stop Recording' : 'Start Recording'}
            </div>
          </div>
          
          {/* Audio Level Indicator */}
          {isCapturing && (
            <div className="audio-level-ring">
              <div 
                className="audio-level-fill"
                style={{ 
                  transform: `scale(${1 + audioLevel * 0.5})`,
                  opacity: 0.3 + audioLevel * 0.7
                }}
              />
            </div>
          )}
        </button>
      </div>

      {/* Recording Status */}
      <div className="recording-status">
        {isCapturing && (
          <div className="recording-info active">
            <div className="recording-indicator">
              <div className="recording-dot"></div>
              <span>Recording</span>
            </div>
            <div className="recording-duration">
              {formatDuration(recordingDuration)}
            </div>
          </div>
        )}
        
        {!isCapturing && permissionStatus === 'granted' && isInitialized && (
          <div className="recording-info ready">
            <div className="status-indicator ready">
              <span>Ready to record</span>
            </div>
          </div>
        )}
        
        {!isInitialized && (
          <div className="recording-info initializing">
            <div className="status-indicator initializing">
              <div className="loading-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <span>Initializing...</span>
            </div>
          </div>
        )}
      </div>

      {/* Audio Visualizer */}
      {isCapturing && (
        <div className="audio-visualizer">
          <div className="visualizer-bars">
            {Array.from({ length: 20 }, (_, i) => (
              <div
                key={i}
                className="visualizer-bar"
                style={{
                  height: `${Math.max(5, audioLevel * 100 * (0.5 + Math.random() * 0.5))}%`,
                  animationDelay: `${i * 0.05}s`
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="recording-error">
          <div className="error-icon">⚠️</div>
          <div className="error-text">{error}</div>
        </div>
      )}

      {/* Disabled State Messages */}
      {permissionStatus !== 'granted' && (
        <div className="recording-disabled-message">
          <span className="disabled-icon">🔒</span>
          Microphone access required to start recording
        </div>
      )}
    </div>
  );
};

export default RecordingControls;