import React, { useState, useEffect } from 'react';
import { useAudio } from '../context/AudioContext';
import './PermissionsHandler.css';

const PermissionsHandler = () => {
  const { permissionStatus, requestPermissions, checkPermissions } = useAudio();
  const [isRequesting, setIsRequesting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Component mounted - permission status will be handled by AudioContext
  }, [permissionStatus]);

  const handleRequestPermissions = async () => {
    setIsRequesting(true);
    setError(null);
    
    try {
      await requestPermissions();
    } catch (error) {
      setError(error.message);
    } finally {
      setIsRequesting(false);
    }
  };

  const getPermissionStatusInfo = () => {
    switch (permissionStatus) {
      case 'granted':
        return {
          icon: '✅',
          title: 'Microphone Access Granted',
          message: 'You can now use voice recognition features.',
          color: 'success'
        };
      case 'denied':
        return {
          icon: '❌',
          title: 'Microphone Access Denied',
          message: 'Please enable microphone access in your browser settings to use voice recognition.',
          color: 'error'
        };
      case 'prompt':
        return {
          icon: '🎤',
          title: 'Microphone Access Required',
          message: 'This application needs access to your microphone for voice recognition.',
          color: 'info'
        };
      default:
        return {
          icon: '🔄',
          title: 'Checking Microphone Access',
          message: 'Please wait while we check your microphone permissions.',
          color: 'info'
        };
    }
  };

  const statusInfo = getPermissionStatusInfo();

  return (
    <div className="permissions-handler">
      <div className={`permissions-card ${statusInfo.color}`}>
        <div className="permissions-icon">
          {statusInfo.icon}
        </div>
        
        <h2 className="permissions-title">
          {statusInfo.title}
        </h2>
        
        <p className="permissions-message">
          {statusInfo.message}
        </p>
        
        {error && (
          <div className="error-message">
            <strong>Error:</strong> {error}
          </div>
        )}
        
        {permissionStatus === 'denied' && (
          <div className="manual-instructions">
            <h3>How to enable microphone access:</h3>
            <div className="browser-instructions">
              <h4>Chrome/Edge:</h4>
              <ol>
                <li>Click the microphone icon (🎤) or lock icon (🔒) in the address bar</li>
                <li>Select "Allow" for microphone access</li>
                <li>Click "Refresh" below</li>
              </ol>
              
              <h4>Firefox:</h4>
              <ol>
                <li>Click the microphone icon or shield icon in the address bar</li>
                <li>Select "Allow" and check "Remember this decision"</li>
                <li>Click "Refresh" below</li>
              </ol>
              
              <h4>Safari:</h4>
              <ol>
                <li>Go to Safari → Settings → Websites → Microphone</li>
                <li>Find this website and select "Allow"</li>
                <li>Click "Refresh" below</li>
              </ol>
            </div>
            <div className="troubleshooting">
              <h4>Still having issues?</h4>
              <ul>
                <li>Make sure you're using HTTPS (https://) or localhost</li>
                <li>Check that your microphone is connected and working</li>
                <li>Close other applications that might be using the microphone</li>
                <li>Try refreshing the page or restarting your browser</li>
              </ul>
            </div>
          </div>
        )}
        
        <div className="permissions-actions">
          {permissionStatus === 'prompt' && (
            <button
              onClick={handleRequestPermissions}
              disabled={isRequesting}
              className="request-button primary"
            >
              {isRequesting ? (
                <>
                  <span className="loading-spinner small"></span>
                  Requesting Access...
                </>
              ) : (
                <>
                  <span className="button-icon">🎤</span>
                  Grant Microphone Access
                </>
              )}
            </button>
          )}
          
          {permissionStatus === 'denied' && (
            <button
              onClick={handleRequestPermissions}
              disabled={isRequesting}
              className="request-button secondary"
            >
              {isRequesting ? 'Checking...' : 'Try Again'}
            </button>
          )}
          
          <button
            onClick={() => window.location.reload()}
            className="request-button secondary"
          >
            Refresh Page
          </button>
        </div>
        
        <div className="privacy-notice">
          <h4>🔒 Privacy Notice</h4>
          <p>
            Your voice data is processed entirely on your device using WebAssembly. 
            No audio data is sent to external servers or stored remotely.
          </p>
        </div>
      </div>
    </div>
  );
};

export default PermissionsHandler;