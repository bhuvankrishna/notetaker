import React, { useState, useRef, useEffect } from 'react';
import { useTranscription } from '../context/TranscriptionContext';
import './TranscriptionDisplay.css';

const TranscriptionDisplay = () => {
  const { 
    transcriptions, 
    currentTranscription, 
    isRunning,
    clearTranscriptions,
    downloadTranscriptions 
  } = useTranscription();

  const [selectedFormat, setSelectedFormat] = useState('text');
  const [isAutoScroll, setIsAutoScroll] = useState(true);
  const [filter, setFilter] = useState('');
  const transcriptionListRef = useRef(null);

  // Auto-scroll to bottom when new transcriptions arrive
  useEffect(() => {
    if (isAutoScroll && transcriptionListRef.current) {
      transcriptionListRef.current.scrollTop = transcriptionListRef.current.scrollHeight;
    }
  }, [transcriptions, isAutoScroll]);

  const filteredTranscriptions = transcriptions.filter(t =>
    !filter || t.text.toLowerCase().includes(filter.toLowerCase())
  );

  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    const isAtBottom = scrollTop + clientHeight >= scrollHeight - 10;
    setIsAutoScroll(isAtBottom);
  };

  const copyAllToClipboard = async () => {
    const text = filteredTranscriptions
      .map(t => `[${new Date(t.timestamp).toLocaleTimeString()}] ${t.text}`)
      .join('\n');
    
    try {
      await navigator.clipboard.writeText(text);
      // Could add a toast notification here
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
    }
  };

  const getConfidenceColor = (confidence) => {
    if (confidence >= 0.8) return 'high';
    if (confidence >= 0.6) return 'medium';
    return 'low';
  };

  const formatTimestamp = (timestamp) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  return (
    <div className="transcription-display">
      {/* Header */}
      <div className="transcription-header">
        <div className="header-left">
          <h3>Live Transcription</h3>
          <div className="transcription-count">
            {filteredTranscriptions.length} segments
            {filter && ` (filtered from ${transcriptions.length})`}
          </div>
        </div>
        
        <div className="header-actions">
          {/* Search/Filter */}
          <div className="search-container">
            <input
              type="text"
              placeholder="Filter transcriptions..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="filter-input"
            />
            {filter && (
              <button
                onClick={() => setFilter('')}
                className="clear-filter"
                aria-label="Clear filter"
              >
                ✕
              </button>
            )}
          </div>

          {/* Export Format */}
          <select
            value={selectedFormat}
            onChange={(e) => setSelectedFormat(e.target.value)}
            className="format-select"
          >
            <option value="text">Text</option>
            <option value="json">JSON</option>
            <option value="csv">CSV</option>
          </select>

          {/* Action Buttons */}
          <button
            onClick={() => downloadTranscriptions(selectedFormat)}
            disabled={transcriptions.length === 0}
            className="action-button download"
            title="Download transcriptions"
          >
            📥 Download
          </button>

          <button
            onClick={copyAllToClipboard}
            disabled={filteredTranscriptions.length === 0}
            className="action-button copy"
            title="Copy all to clipboard"
          >
            📋 Copy
          </button>

          <button
            onClick={clearTranscriptions}
            disabled={transcriptions.length === 0}
            className="action-button clear"
            title="Clear all transcriptions"
          >
            🗑️ Clear
          </button>
        </div>
      </div>

      {/* Current/Live Transcription */}
      {isRunning && currentTranscription && (
        <div className="current-transcription">
          <div className="current-label">
            <div className="live-indicator">
              <div className="live-dot"></div>
              <span>Live</span>
            </div>
          </div>
          <div className="current-text">{currentTranscription}</div>
        </div>
      )}

      {/* Transcription List */}
      <div className="transcription-content">
        {filteredTranscriptions.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🎤</div>
            <h4>No transcriptions yet</h4>
            <p>
              {isRunning 
                ? 'Start speaking to see your words transcribed here.'
                : 'Click "Start Recording" to begin transcribing your speech.'
              }
            </p>
            {filter && (
              <p className="filter-message">
                No transcriptions match "{filter}". <br />
                <button onClick={() => setFilter('')} className="link-button">
                  Clear filter
                </button> to see all transcriptions.
              </p>
            )}
          </div>
        ) : (
          <div 
            className="transcription-list"
            ref={transcriptionListRef}
            onScroll={handleScroll}
          >
            {filteredTranscriptions.map((transcription, index) => (
              <div 
                key={transcription.id} 
                className="transcription-item"
                data-confidence={getConfidenceColor(transcription.confidence)}
              >
                <div className="transcription-meta">
                  <span className="transcription-time">
                    {formatTimestamp(transcription.timestamp)}
                  </span>
                  <div className="transcription-confidence">
                    <div 
                      className={`confidence-indicator ${getConfidenceColor(transcription.confidence)}`}
                      title={`Confidence: ${Math.round(transcription.confidence * 100)}%`}
                    >
                      <div 
                        className="confidence-fill"
                        style={{ width: `${transcription.confidence * 100}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
                
                <div className="transcription-text">
                  {transcription.text}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Auto-scroll toggle */}
      {filteredTranscriptions.length > 0 && (
        <div className="transcription-footer">
          <label className="auto-scroll-toggle">
            <input
              type="checkbox"
              checked={isAutoScroll}
              onChange={(e) => setIsAutoScroll(e.target.checked)}
            />
            <span className="toggle-text">Auto-scroll to latest</span>
          </label>
          
          {!isAutoScroll && (
            <button
              onClick={() => {
                setIsAutoScroll(true);
                if (transcriptionListRef.current) {
                  transcriptionListRef.current.scrollTop = transcriptionListRef.current.scrollHeight;
                }
              }}
              className="scroll-to-bottom"
            >
              ⬇️ Jump to latest
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default TranscriptionDisplay;