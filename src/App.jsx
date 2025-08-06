import React from 'react';
import { AudioProvider } from './context/AudioContext';
import { TranscriptionProvider } from './context/TranscriptionContext';
import { SettingsProvider } from './context/SettingsContext';
import MainInterface from './components/MainInterface';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/App.css';

function App() {
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <AudioProvider>
          <TranscriptionProvider>
            <div className="app">
              <header className="app-header">
                <h1>Offline Voice Notetaker</h1>
                <p className="app-subtitle">
                  Real-time speech recognition • No data leaves your computer
                </p>
              </header>
              
              <main className="app-main">
                <MainInterface />
              </main>
              
              <footer className="app-footer">
                <p>&copy; 2024 Voice Note-Taker Team • Privacy-first offline transcription</p>
              </footer>
            </div>
          </TranscriptionProvider>
        </AudioProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
}

export default App;