import React, { createContext, useContext, useReducer, useCallback, useRef, useEffect } from 'react';
import { useAudio } from './AudioContext';
import { useSettings } from './SettingsContext';

const TranscriptionContext = createContext();

const initialState = {
  isInitialized: false,
  isRunning: false,
  isProcessing: false,
  transcriptions: [],
  currentTranscription: '',
  stats: {
    totalProcessingTime: 0,
    processedSegments: 0,
    averageConfidence: 0,
    wordCount: 0
  },
  error: null
};

const transcriptionReducer = (state, action) => {
  switch (action.type) {
    case 'SET_INITIALIZED':
      return { ...state, isInitialized: action.payload };
    
    case 'SET_RUNNING':
      return { ...state, isRunning: action.payload };
    
    case 'SET_PROCESSING':
      return { ...state, isProcessing: action.payload };
    
    case 'ADD_TRANSCRIPTION':
      const newTranscription = {
        id: Date.now(),
        text: action.payload.text,
        confidence: action.payload.confidence,
        timestamp: action.payload.timestamp || Date.now()
      };
      
      return {
        ...state,
        transcriptions: [...state.transcriptions, newTranscription],
        currentTranscription: action.payload.text,
        stats: {
          ...state.stats,
          processedSegments: state.stats.processedSegments + 1,
          wordCount: state.stats.wordCount + (action.payload.text.trim().split(/\s+/).length || 0),
          averageConfidence: (state.stats.averageConfidence * state.stats.processedSegments + action.payload.confidence) / (state.stats.processedSegments + 1)
        }
      };
    
    case 'UPDATE_CURRENT_TRANSCRIPTION':
      return { ...state, currentTranscription: action.payload };
    
    case 'CLEAR_TRANSCRIPTIONS':
      return { 
        ...state, 
        transcriptions: [], 
        currentTranscription: '',
        stats: { ...state.stats, wordCount: 0 }
      };
    
    case 'UPDATE_STATS':
      return { 
        ...state, 
        stats: { ...state.stats, ...action.payload }
      };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    
    default:
      return state;
  }
};

export const TranscriptionProvider = ({ children }) => {
  const [state, dispatch] = useReducer(transcriptionReducer, initialState);
  const { settings } = useSettings();
  const { addAudioCallback } = useAudio();
  
  // Transcription engine refs
  const transcriptionEngineRef = useRef(null);
  const audioQueueRef = useRef([]);
  const processTimeoutRef = useRef(null);
  const isProcessingRef = useRef(false);

  // Initialize transcription engine
  useEffect(() => {
    const initializeEngine = async () => {
      try {
        console.log('[TranscriptionContext] Initializing transcription engine...');
        
        // Import transcription engine dynamically
        const { TranscriptionEngine } = await import('../services/TranscriptionEngine');
        
        transcriptionEngineRef.current = new TranscriptionEngine();
        
        // Set up callbacks
        transcriptionEngineRef.current.onTranscription = (text, confidence) => {
          console.log('[TranscriptionContext] Received transcription:', text);
          dispatch({
            type: 'ADD_TRANSCRIPTION',
            payload: { text, confidence }
          });
        };
        
        transcriptionEngineRef.current.onError = (error) => {
          console.error('[TranscriptionContext] Transcription error:', error);
          dispatch({ type: 'SET_ERROR', payload: error.message });
        };
        
        // Initialize engine
        console.log('[TranscriptionContext] Starting engine initialization...');
        await transcriptionEngineRef.current.initialize();
        console.log('[TranscriptionContext] Engine initialized successfully');
        
        dispatch({ type: 'SET_INITIALIZED', payload: true });
        
      } catch (error) {
        console.error('[TranscriptionContext] Failed to initialize transcription engine:', error);
        dispatch({ type: 'SET_ERROR', payload: `Failed to initialize transcription engine: ${error.message}` });
      }
    };

    initializeEngine();
    
    return () => {
      if (transcriptionEngineRef.current) {
        transcriptionEngineRef.current.stop();
      }
      if (processTimeoutRef.current) {
        clearTimeout(processTimeoutRef.current);
      }
    };
  }, []);

  // Define processAudioQueue first
  const processAudioQueue = useCallback(async () => {
    if (isProcessingRef.current || audioQueueRef.current.length === 0) {
      processTimeoutRef.current = null;
      return;
    }

    isProcessingRef.current = true;
    dispatch({ type: 'SET_PROCESSING', payload: true });

    try {
      // Process audio chunks
      const chunks = audioQueueRef.current.splice(0, 10); // Process up to 10 chunks
      console.log('[TranscriptionContext] Processing', chunks.length, 'audio chunks');
      
      for (const chunk of chunks) {
        if (transcriptionEngineRef.current && state.isRunning) {
          await transcriptionEngineRef.current.processAudio(chunk);
        }
      }
    } catch (error) {
      console.error('[TranscriptionContext] Error processing audio queue:', error);
    } finally {
      isProcessingRef.current = false;
      dispatch({ type: 'SET_PROCESSING', payload: false });
      processTimeoutRef.current = null;
      
      // Schedule next processing if there's more audio
      if (audioQueueRef.current.length > 0 && state.isRunning) {
        processTimeoutRef.current = setTimeout(() => processAudioQueue(), 250);
      }
    }
  }, [state.isRunning]);

  // Update engine configuration when settings change
  useEffect(() => {
    if (transcriptionEngineRef.current && state.isInitialized) {
      transcriptionEngineRef.current.updateConfig({
        language: settings.language,
        modelSize: settings.modelSize,
        vadEnabled: settings.vadEnabled,
        confidenceThreshold: settings.confidenceThreshold,
        processingMode: settings.processingMode,
        streamingConfig: settings.streamingConfig
      });
    }
  }, [settings, state.isInitialized]);

  // Set up audio processing
  useEffect(() => {
    if (!addAudioCallback) {
      console.log('[TranscriptionContext] addAudioCallback not available');
      return;
    }

    console.log('[TranscriptionContext] Setting up audio callback');
    const removeAudioCallback = addAudioCallback((audioData) => {
      if (state.isRunning && transcriptionEngineRef.current) {
        console.log('[TranscriptionContext] Received audio data, level:', audioData.level);
        
        // Add to queue for processing
        audioQueueRef.current.push(audioData);
        
        // Limit queue size
        if (audioQueueRef.current.length > 100) {
          audioQueueRef.current.shift();
        }
        
        // Schedule processing if not already processing
        if (!isProcessingRef.current && !processTimeoutRef.current) {
          processTimeoutRef.current = setTimeout(() => processAudioQueue(), 100);
        }
      } else if (audioData.level > 0.01) {
        console.log('[TranscriptionContext] Audio data received but not processing - running:', state.isRunning, 'engine:', !!transcriptionEngineRef.current);
      }
    });

    return removeAudioCallback;
  }, [state.isRunning, addAudioCallback]);

  const startTranscription = useCallback(async () => {
    try {
      console.log('[TranscriptionContext] startTranscription called, initialized:', state.isInitialized, 'running:', state.isRunning);
      
      if (!state.isInitialized) {
        throw new Error('Transcription engine not initialized');
      }
      
      if (state.isRunning) {
        console.log('[TranscriptionContext] Transcription already running');
        return;
      }
      
      console.log('[TranscriptionContext] Starting transcription engine...');
      await transcriptionEngineRef.current.start();
      dispatch({ type: 'SET_RUNNING', payload: true });
      
      console.log('[TranscriptionContext] Transcription started successfully');
      
    } catch (error) {
      console.error('[TranscriptionContext] Failed to start transcription:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      throw error;
    }
  }, [state.isInitialized, state.isRunning]);

  const stopTranscription = useCallback(async () => {
    try {
      dispatch({ type: 'SET_RUNNING', payload: false });
      
      if (transcriptionEngineRef.current) {
        await transcriptionEngineRef.current.stop();
      }
      
      // Clear processing queue
      audioQueueRef.current = [];
      if (processTimeoutRef.current) {
        clearTimeout(processTimeoutRef.current);
        processTimeoutRef.current = null;
      }
      
      console.log('Transcription stopped');
      
    } catch (error) {
      console.error('Failed to stop transcription:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
    }
  }, []);

  const clearTranscriptions = useCallback(() => {
    dispatch({ type: 'CLEAR_TRANSCRIPTIONS' });
  }, []);

  const exportTranscriptions = useCallback((format = 'text') => {
    const transcriptions = state.transcriptions;
    
    switch (format) {
      case 'json':
        return JSON.stringify(transcriptions, null, 2);
      
      case 'csv':
        const csvHeader = 'Timestamp,Text,Confidence\n';
        const csvData = transcriptions
          .map(t => `"${new Date(t.timestamp).toISOString()}","${t.text.replace(/"/g, '""')}",${t.confidence}`)
          .join('\n');
        return csvHeader + csvData;
      
      case 'text':
      default:
        return transcriptions
          .map(t => `[${new Date(t.timestamp).toLocaleTimeString()}] ${t.text}`)
          .join('\n');
    }
  }, [state.transcriptions]);

  const downloadTranscriptions = useCallback((format = 'text') => {
    const data = exportTranscriptions(format);
    const mimeTypes = {
      'text': 'text/plain',
      'json': 'application/json',
      'csv': 'text/csv'
    };
    
    const blob = new Blob([data], { type: mimeTypes[format] || 'text/plain' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `transcription-${new Date().toISOString().split('T')[0]}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    URL.revokeObjectURL(url);
  }, [exportTranscriptions]);

  const getEngineStatus = useCallback(() => {
    if (transcriptionEngineRef.current) {
      return transcriptionEngineRef.current.getStatus();
    }
    return null;
  }, []);

  const value = {
    ...state,
    transcriptionEngine: transcriptionEngineRef.current,
    startTranscription,
    stopTranscription,
    clearTranscriptions,
    exportTranscriptions,
    downloadTranscriptions,
    getEngineStatus
  };

  return (
    <TranscriptionContext.Provider value={value}>
      {children}
    </TranscriptionContext.Provider>
  );
};

export const useTranscription = () => {
  const context = useContext(TranscriptionContext);
  if (!context) {
    throw new Error('useTranscription must be used within a TranscriptionProvider');
  }
  return context;
};