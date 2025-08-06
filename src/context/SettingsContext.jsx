import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { openDB } from 'idb';

const SettingsContext = createContext();

const DEFAULT_SETTINGS = {
  language: 'en',
  modelSize: 'tiny',
  vadEnabled: true,
  confidenceThreshold: 0.7,
  processingMode: 'balanced',
  microphoneGain: 1.0,
  noiseReduction: true,
  echoCancellation: true,
  autoGainControl: true,
  streamingConfig: {
    enableStreaming: true,
    chunkSizeMs: 250,
    overlapMs: 50,
    priorityProcessing: true,
    resultStreaming: true,
    latencyOptimization: true
  }
};

const settingsReducer = (state, action) => {
  switch (action.type) {
    case 'LOAD_SETTINGS':
      return { ...state, ...action.payload };
    
    case 'UPDATE_SETTING':
      return {
        ...state,
        [action.key]: action.value
      };
    
    case 'UPDATE_STREAMING_CONFIG':
      return {
        ...state,
        streamingConfig: {
          ...state.streamingConfig,
          ...action.payload
        }
      };
    
    case 'RESET_SETTINGS':
      return { ...DEFAULT_SETTINGS };
    
    default:
      return state;
  }
};

let db = null;

const initDB = async () => {
  if (!db) {
    db = await openDB('voice-notetaker', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
      },
    });
  }
  return db;
};

export const SettingsProvider = ({ children }) => {
  const [settings, dispatch] = useReducer(settingsReducer, DEFAULT_SETTINGS);

  // Load settings from IndexedDB on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const database = await initDB();
        const savedSettings = await database.get('settings', 'user-settings');
        
        if (savedSettings) {
          dispatch({ type: 'LOAD_SETTINGS', payload: savedSettings });
        }
      } catch (error) {
        console.error('Failed to load settings from IndexedDB:', error);
        // Fallback to localStorage
        try {
          const savedSettings = localStorage.getItem('voice-notetaker-settings');
          if (savedSettings) {
            dispatch({ type: 'LOAD_SETTINGS', payload: JSON.parse(savedSettings) });
          }
        } catch (localError) {
          console.error('Failed to load settings from localStorage:', localError);
        }
      }
    };

    loadSettings();
  }, []);

  // Save settings to IndexedDB whenever settings change
  useEffect(() => {
    const saveSettings = async () => {
      try {
        const database = await initDB();
        await database.put('settings', settings, 'user-settings');
      } catch (error) {
        console.error('Failed to save settings to IndexedDB:', error);
        // Fallback to localStorage
        try {
          localStorage.setItem('voice-notetaker-settings', JSON.stringify(settings));
        } catch (localError) {
          console.error('Failed to save settings to localStorage:', localError);
        }
      }
    };

    // Don't save on initial load
    if (settings !== DEFAULT_SETTINGS) {
      saveSettings();
    }
  }, [settings]);

  const updateSetting = (key, value) => {
    dispatch({ type: 'UPDATE_SETTING', key, value });
  };

  const updateStreamingConfig = (config) => {
    dispatch({ type: 'UPDATE_STREAMING_CONFIG', payload: config });
  };

  const resetSettings = () => {
    dispatch({ type: 'RESET_SETTINGS' });
  };

  const getSupportedLanguages = () => {
    return [
      { value: 'en', label: 'English' },
      { value: 'es', label: 'Spanish' },
      { value: 'fr', label: 'French' },
      { value: 'de', label: 'German' }
    ];
  };

  const getSupportedModelSizes = () => {
    return [
      { value: 'tiny', label: 'Tiny (fastest, least accurate)' },
      { value: 'base', label: 'Base (balanced)' },
      { value: 'small', label: 'Small (slower, more accurate)' },
      { value: 'medium', label: 'Medium (slowest, most accurate)' }
    ];
  };

  const getProcessingModes = () => {
    return [
      { value: 'fast', label: 'Fast (low latency)' },
      { value: 'balanced', label: 'Balanced' },
      { value: 'accurate', label: 'Accurate (high quality)' }
    ];
  };

  const value = {
    settings,
    updateSetting,
    updateStreamingConfig,
    resetSettings,
    getSupportedLanguages,
    getSupportedModelSizes,
    getProcessingModes
  };

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};