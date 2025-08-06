import React, { useState, useEffect } from 'react';
import { useAudio } from '../context/AudioContext';
import { useTranscription } from '../context/TranscriptionContext';
import './StatsDisplay.css';

const StatsDisplay = () => {
  const { stats: audioStats, getAnalyserData } = useAudio();
  const { stats: transcriptionStats } = useTranscription();
  const [refreshInterval, setRefreshInterval] = useState(1000);
  const [isAutoRefresh, setIsAutoRefresh] = useState(true);

  // Auto-refresh stats
  useEffect(() => {
    if (!isAutoRefresh) return;
    
    const interval = setInterval(() => {
      // Force component re-render to update stats
      setRefreshInterval(prev => prev);
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [refreshInterval, isAutoRefresh]);

  const formatTime = (ms) => {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    
    if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  };

  const formatNumber = (num) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num?.toString() || '0';
  };

  const StatCard = ({ title, value, subtitle, color = 'blue', icon }) => (
    <div className={`stat-card ${color}`}>
      <div className="stat-header">
        <div className="stat-icon">{icon}</div>
        <div className="stat-title">{title}</div>
      </div>
      <div className="stat-value">{value}</div>
      {subtitle && <div className="stat-subtitle">{subtitle}</div>}
    </div>
  );

  const calculateWordsPerMinute = () => {
    const sessionTimeInMinutes = (audioStats.sessionTime || 0) / 60000;
    const wordCount = transcriptionStats.wordCount || 0;
    
    if (sessionTimeInMinutes === 0) return 0;
    return Math.round(wordCount / sessionTimeInMinutes);
  };

  const getAudioLevelBars = () => {
    const analyserData = getAnalyserData();
    if (!analyserData) return null;

    const bars = Array.from(analyserData.slice(0, 20));
    return bars.map((value, index) => (
      <div
        key={index}
        className="audio-bar"
        style={{
          height: `${Math.max(2, (value / 255) * 100)}%`,
          backgroundColor: value > 150 ? '#ef4444' : value > 100 ? '#f59e0b' : '#10b981'
        }}
      />
    ));
  };

  return (
    <div className="stats-display">
      <div className="stats-header">
        <h3>Performance Statistics</h3>
        <div className="stats-controls">
          <label className="auto-refresh-toggle">
            <input
              type="checkbox"
              checked={isAutoRefresh}
              onChange={(e) => setIsAutoRefresh(e.target.checked)}
            />
            <span>Auto-refresh</span>
          </label>
          
          <select
            value={refreshInterval}
            onChange={(e) => setRefreshInterval(parseInt(e.target.value))}
            disabled={!isAutoRefresh}
            className="refresh-interval"
          >
            <option value={500}>0.5s</option>
            <option value={1000}>1s</option>
            <option value={2000}>2s</option>
            <option value={5000}>5s</option>
          </select>
        </div>
      </div>

      <div className="stats-grid">
        {/* Session Stats */}
        <StatCard
          title="Session Time"
          value={formatTime(audioStats.sessionTime || 0)}
          icon="⏱️"
          color="blue"
        />
        
        <StatCard
          title="Words Transcribed"
          value={formatNumber(transcriptionStats.wordCount || 0)}
          subtitle={`${calculateWordsPerMinute()} WPM`}
          icon="💬"
          color="green"
        />
        
        <StatCard
          title="Segments Processed"
          value={formatNumber(transcriptionStats.processedSegments || 0)}
          subtitle={`${Math.round((transcriptionStats.averageConfidence || 0) * 100)}% avg confidence`}
          icon="📝"
          color="purple"
        />
        
        <StatCard
          title="Audio Frames"
          value={formatNumber(audioStats.processedFrames || 0)}
          subtitle={`${(audioStats.averageProcessingTime || 0).toFixed(1)}ms avg`}
          icon="🎵"
          color="orange"
        />
      </div>

      {/* Audio Visualizer */}
      <div className="audio-section">
        <h4>🎤 Real-time Audio Level</h4>
        <div className="audio-visualizer-container">
          <div className="audio-visualizer">
            {getAudioLevelBars()}
          </div>
          <div className="audio-level-text">
            Audio activity visualization
          </div>
        </div>
      </div>

      {/* Performance Metrics */}
      <div className="performance-section">
        <h4>⚡ Performance Metrics</h4>
        <div className="performance-grid">
          <div className="metric-item">
            <span className="metric-label">Max Processing Time:</span>
            <span className="metric-value">
              {(audioStats.maxProcessingTime || 0).toFixed(2)}ms
            </span>
          </div>
          
          <div className="metric-item">
            <span className="metric-label">Buffer Underruns:</span>
            <span className="metric-value">
              {audioStats.bufferUnderruns || 0}
            </span>
          </div>
          
          <div className="metric-item">
            <span className="metric-label">Buffer Overruns:</span>
            <span className="metric-value">
              {audioStats.bufferOverruns || 0}
            </span>
          </div>
          
          <div className="metric-item">
            <span className="metric-label">Real-time Ratio:</span>
            <span className="metric-value">
              {(audioStats.realTimeRatio || 0).toFixed(2)}x
            </span>
          </div>
          
          <div className="metric-item">
            <span className="metric-label">Total Processing:</span>
            <span className="metric-value">
              {formatTime(transcriptionStats.totalProcessingTime || 0)}
            </span>
          </div>
          
          <div className="metric-item">
            <span className="metric-label">Engine Status:</span>
            <span className="metric-value status-indicator">
              {transcriptionStats.processedSegments > 0 ? '🟢 Active' : '⭕ Idle'}
            </span>
          </div>
        </div>
      </div>

      {/* System Information */}
      <div className="system-section">
        <h4>💻 System Information</h4>
        <div className="system-grid">
          <div className="system-item">
            <span className="system-label">Browser:</span>
            <span className="system-value">
              {navigator.userAgent.match(/Chrome|Firefox|Safari|Edge/)?.[0] || 'Unknown'}
            </span>
          </div>
          
          <div className="system-item">
            <span className="system-label">Audio Context:</span>
            <span className="system-value">
              {window.AudioContext ? '✅ Supported' : '❌ Not Supported'}
            </span>
          </div>
          
          <div className="system-item">
            <span className="system-label">AudioWorklet:</span>
            <span className="system-value">
              {window.AudioWorkletNode ? '✅ Supported' : '❌ Not Supported'}
            </span>
          </div>
          
          <div className="system-item">
            <span className="system-label">SharedArrayBuffer:</span>
            <span className="system-value">
              {typeof SharedArrayBuffer !== 'undefined' ? '✅ Available' : '❌ Not Available'}
            </span>
          </div>
          
          <div className="system-item">
            <span className="system-label">Hardware Concurrency:</span>
            <span className="system-value">
              {navigator.hardwareConcurrency || 'Unknown'} cores
            </span>
          </div>
          
          <div className="system-item">
            <span className="system-label">Memory (Est.):</span>
            <span className="system-value">
              {navigator.deviceMemory ? `${navigator.deviceMemory}GB` : 'Unknown'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StatsDisplay;