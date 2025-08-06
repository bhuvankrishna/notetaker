import React, { useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useTranscription } from '../context/TranscriptionContext';
import './SettingsPanel.css';

const SettingsPanel = () => {
  const { 
    settings, 
    updateSetting, 
    updateStreamingConfig,
    resetSettings,
    getSupportedLanguages,
    getSupportedModelSizes,
    getProcessingModes
  } = useSettings();

  const { getEngineStatus } = useTranscription();
  
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [engineStatus, setEngineStatus] = useState(null);

  // Get engine status
  React.useEffect(() => {
    const status = getEngineStatus();
    setEngineStatus(status);
  }, [getEngineStatus]);

  const handleSettingChange = (key, value) => {
    updateSetting(key, value);
  };

  const handleStreamingConfigChange = (key, value) => {
    updateStreamingConfig({ [key]: value });
  };

  const handleResetSettings = () => {
    if (window.confirm('Reset all settings to defaults? This cannot be undone.')) {
      resetSettings();
    }
  };

  const SettingGroup = ({ title, children }) => (
    <div className="setting-group">
      <h4 className="setting-group-title">{title}</h4>
      <div className="setting-group-content">
        {children}
      </div>
    </div>
  );

  const SettingItem = ({ label, description, children, fullWidth = false }) => (
    <div className={`setting-item ${fullWidth ? 'full-width' : ''}`}>
      <div className="setting-label">
        <label>{label}</label>
        {description && <span className="setting-description">{description}</span>}
      </div>
      <div className="setting-control">
        {children}
      </div>
    </div>
  );

  return (
    <div className="settings-panel">
      <div className="settings-header">
        <h3>Settings</h3>
        <div className="settings-actions">
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="toggle-advanced"
          >
            {showAdvanced ? '🔧 Hide Advanced' : '⚙️ Advanced'}
          </button>
          <button
            onClick={handleResetSettings}
            className="reset-button"
          >
            🔄 Reset All
          </button>
        </div>
      </div>

      <div className="settings-content">
        {/* Basic Settings */}
        <SettingGroup title="🎤 Audio & Language">
          <SettingItem 
            label="Language"
            description="Speech recognition language"
          >
            <select
              value={settings.language}
              onChange={(e) => handleSettingChange('language', e.target.value)}
              className="setting-select"
            >
              {getSupportedLanguages().map(lang => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
          </SettingItem>

          <SettingItem 
            label="Model Size"
            description="Larger models are more accurate but slower"
          >
            <select
              value={settings.modelSize}
              onChange={(e) => handleSettingChange('modelSize', e.target.value)}
              className="setting-select"
            >
              {getSupportedModelSizes().map(model => (
                <option key={model.value} value={model.value}>
                  {model.label}
                </option>
              ))}
            </select>
          </SettingItem>

          <SettingItem 
            label="Processing Mode"
            description="Balance between speed and accuracy"
          >
            <select
              value={settings.processingMode}
              onChange={(e) => handleSettingChange('processingMode', e.target.value)}
              className="setting-select"
            >
              {getProcessingModes().map(mode => (
                <option key={mode.value} value={mode.value}>
                  {mode.label}
                </option>
              ))}
            </select>
          </SettingItem>
        </SettingGroup>

        {/* Audio Enhancement */}
        <SettingGroup title="🔊 Audio Enhancement">
          <SettingItem 
            label="Voice Activity Detection"
            description="Only process audio when speech is detected"
          >
            <label className="setting-checkbox">
              <input
                type="checkbox"
                checked={settings.vadEnabled}
                onChange={(e) => handleSettingChange('vadEnabled', e.target.checked)}
              />
              <span className="checkmark"></span>
            </label>
          </SettingItem>

          <SettingItem 
            label="Noise Reduction"
            description="Reduce background noise"
          >
            <label className="setting-checkbox">
              <input
                type="checkbox"
                checked={settings.noiseReduction}
                onChange={(e) => handleSettingChange('noiseReduction', e.target.checked)}
              />
              <span className="checkmark"></span>
            </label>
          </SettingItem>

          <SettingItem 
            label="Echo Cancellation"
            description="Cancel echo from speakers"
          >
            <label className="setting-checkbox">
              <input
                type="checkbox"
                checked={settings.echoCancellation}
                onChange={(e) => handleSettingChange('echoCancellation', e.target.checked)}
              />
              <span className="checkmark"></span>
            </label>
          </SettingItem>

          <SettingItem 
            label="Auto Gain Control"
            description="Automatically adjust microphone sensitivity"
          >
            <label className="setting-checkbox">
              <input
                type="checkbox"
                checked={settings.autoGainControl}
                onChange={(e) => handleSettingChange('autoGainControl', e.target.checked)}
              />
              <span className="checkmark"></span>
            </label>
          </SettingItem>

          <SettingItem 
            label="Microphone Gain"
            description={`Current: ${Math.round(settings.microphoneGain * 100)}%`}
            fullWidth
          >
            <div className="setting-slider">
              <input
                type="range"
                min="0.1"
                max="2.0"
                step="0.1"
                value={settings.microphoneGain}
                onChange={(e) => handleSettingChange('microphoneGain', parseFloat(e.target.value))}
                className="slider"
              />
              <div className="slider-labels">
                <span>10%</span>
                <span>100%</span>
                <span>200%</span>
              </div>
            </div>
          </SettingItem>

          <SettingItem 
            label="Confidence Threshold"
            description={`Minimum confidence: ${Math.round(settings.confidenceThreshold * 100)}%`}
            fullWidth
          >
            <div className="setting-slider">
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={settings.confidenceThreshold}
                onChange={(e) => handleSettingChange('confidenceThreshold', parseFloat(e.target.value))}
                className="slider"
              />
              <div className="slider-labels">
                <span>Low</span>
                <span>Medium</span>
                <span>High</span>
              </div>
            </div>
          </SettingItem>
        </SettingGroup>

        {/* Advanced Settings */}
        {showAdvanced && (
          <>
            <SettingGroup title="⚡ Real-time Processing">
              <SettingItem 
                label="Enable Streaming"
                description="Process audio in real-time chunks"
              >
                <label className="setting-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.streamingConfig.enableStreaming}
                    onChange={(e) => handleStreamingConfigChange('enableStreaming', e.target.checked)}
                  />
                  <span className="checkmark"></span>
                </label>
              </SettingItem>

              <SettingItem 
                label="Priority Processing"
                description="Prioritize recent audio chunks"
              >
                <label className="setting-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.streamingConfig.priorityProcessing}
                    onChange={(e) => handleStreamingConfigChange('priorityProcessing', e.target.checked)}
                  />
                  <span className="checkmark"></span>
                </label>
              </SettingItem>

              <SettingItem 
                label="Result Streaming"
                description="Stream results as they're processed"
              >
                <label className="setting-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.streamingConfig.resultStreaming}
                    onChange={(e) => handleStreamingConfigChange('resultStreaming', e.target.checked)}
                  />
                  <span className="checkmark"></span>
                </label>
              </SettingItem>

              <SettingItem 
                label="Latency Optimization"
                description="Optimize for low latency processing"
              >
                <label className="setting-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.streamingConfig.latencyOptimization}
                    onChange={(e) => handleStreamingConfigChange('latencyOptimization', e.target.checked)}
                  />
                  <span className="checkmark"></span>
                </label>
              </SettingItem>

              <SettingItem 
                label="Chunk Size"
                description={`${settings.streamingConfig.chunkSizeMs}ms chunks`}
                fullWidth
              >
                <div className="setting-slider">
                  <input
                    type="range"
                    min="100"
                    max="1000"
                    step="50"
                    value={settings.streamingConfig.chunkSizeMs}
                    onChange={(e) => handleStreamingConfigChange('chunkSizeMs', parseInt(e.target.value))}
                    className="slider"
                  />
                  <div className="slider-labels">
                    <span>100ms</span>
                    <span>500ms</span>
                    <span>1000ms</span>
                  </div>
                </div>
              </SettingItem>

              <SettingItem 
                label="Chunk Overlap"
                description={`${settings.streamingConfig.overlapMs}ms overlap`}
                fullWidth
              >
                <div className="setting-slider">
                  <input
                    type="range"
                    min="0"
                    max="200"
                    step="10"
                    value={settings.streamingConfig.overlapMs}
                    onChange={(e) => handleStreamingConfigChange('overlapMs', parseInt(e.target.value))}
                    className="slider"
                  />
                  <div className="slider-labels">
                    <span>0ms</span>
                    <span>100ms</span>
                    <span>200ms</span>
                  </div>
                </div>
              </SettingItem>
            </SettingGroup>

            {/* Engine Status */}
            {engineStatus && (
              <SettingGroup title="📊 Engine Status">
                <div className="engine-status">
                  <div className="status-grid">
                    <div className="status-item">
                      <span className="status-label">Mode:</span>
                      <span className="status-value">
                        {engineStatus.mockMode ? '🎭 Mock' : '🧠 WASM'}
                      </span>
                    </div>
                    <div className="status-item">
                      <span className="status-label">Initialized:</span>
                      <span className="status-value">
                        {engineStatus.isInitialized ? '✅' : '❌'}
                      </span>
                    </div>
                    <div className="status-item">
                      <span className="status-label">Running:</span>
                      <span className="status-value">
                        {engineStatus.isRunning ? '🟢' : '⭕'}
                      </span>
                    </div>
                    <div className="status-item">
                      <span className="status-label">Processing:</span>
                      <span className="status-value">
                        {engineStatus.isProcessing ? '⚡' : '💤'}
                      </span>
                    </div>
                    <div className="status-item">
                      <span className="status-label">Queue Length:</span>
                      <span className="status-value">
                        {engineStatus.queueLength || 0}
                      </span>
                    </div>
                    <div className="status-item">
                      <span className="status-label">Processed:</span>
                      <span className="status-value">
                        {engineStatus.stats?.processedSegments || 0}
                      </span>
                    </div>
                  </div>
                </div>
              </SettingGroup>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default SettingsPanel;