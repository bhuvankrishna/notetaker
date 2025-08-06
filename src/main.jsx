import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App.jsx';
import './styles/index.css';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Check for required APIs
const checkBrowserSupport = () => {
  const requiredFeatures = {
    'getUserMedia': navigator.mediaDevices?.getUserMedia,
    'AudioContext': window.AudioContext || window.webkitAudioContext,
    'MediaRecorder': window.MediaRecorder,
    'IndexedDB': window.indexedDB
  };

  const missingFeatures = Object.entries(requiredFeatures)
    .filter(([name, available]) => !available)
    .map(([name]) => name);

  if (missingFeatures.length > 0) {
    console.error('Missing required browser features:', missingFeatures);
    return false;
  }

  return true;
};

if (checkBrowserSupport()) {
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>
  );
} else {
  // Render unsupported browser message
  ReactDOM.createRoot(document.getElementById('root')).render(
    <div style={{ 
      padding: '20px', 
      textAlign: 'center',
      fontFamily: 'system-ui, sans-serif',
      color: '#721c24',
      backgroundColor: '#f8d7da',
      border: '1px solid #f5c6cb',
      borderRadius: '8px',
      margin: '20px'
    }}>
      <h2>Browser Not Supported</h2>
      <p>Your browser doesn't support all the required features for this application.</p>
      <p>Please use a modern browser like Chrome (116+), Firefox (119+), or Safari (16+).</p>
    </div>
  );
}