import React, { createContext, useContext, useReducer, useCallback, useRef, useEffect } from 'react';
import { useSettings } from './SettingsContext';

const AudioContext = createContext();

const initialState = {
  isCapturing: false,
  permissionStatus: 'prompt',
  stream: null,
  audioLevel: 0,
  error: null,
  stats: {
    sessionTime: 0,
    processedFrames: 0,
    averageProcessingTime: 0,
    bufferUnderruns: 0
  }
};

const audioReducer = (state, action) => {
  switch (action.type) {
    case 'SET_CAPTURING':
      return { ...state, isCapturing: action.payload };
    
    case 'SET_PERMISSION_STATUS':
      return { ...state, permissionStatus: action.payload };
    
    case 'SET_STREAM':
      return { ...state, stream: action.payload };
    
    case 'SET_AUDIO_LEVEL':
      return { ...state, audioLevel: action.payload };
    
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    
    case 'UPDATE_STATS':
      return { 
        ...state, 
        stats: { ...state.stats, ...action.payload }
      };
    
    case 'RESET_STATE':
      return { ...initialState };
    
    default:
      return state;
  }
};

export const AudioProvider = ({ children }) => {
  const [state, dispatch] = useReducer(audioReducer, initialState);
  const { settings } = useSettings();
  
  // Audio processing refs
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const workletNodeRef = useRef(null);
  const processorRef = useRef(null);
  const sessionStartTimeRef = useRef(null);
  const audioCallbacksRef = useRef([]);
  const animationFrameRef = useRef(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, []);

  const cleanup = useCallback(async () => {
    try {
      // Cancel animation frame
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      // Disconnect audio nodes
      if (workletNodeRef.current) {
        workletNodeRef.current.port.onmessage = null;
        workletNodeRef.current.disconnect();
      }
      
      if (processorRef.current) {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      }
      
      if (analyserRef.current) {
        analyserRef.current.disconnect();
      }
      
      if (sourceRef.current) {
        sourceRef.current.disconnect();
      }
      
      // Stop media stream
      if (state.stream) {
        state.stream.getTracks().forEach(track => track.stop());
      }
      
      // Close audio context
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        await audioContextRef.current.close();
      }
      
      // Reset refs
      audioContextRef.current = null;
      analyserRef.current = null;
      sourceRef.current = null;
      workletNodeRef.current = null;
      processorRef.current = null;
      sessionStartTimeRef.current = null;
      
      dispatch({ type: 'RESET_STATE' });
    } catch (error) {
      console.error('Error during audio cleanup:', error);
    }
  }, [state.stream]);

  const checkPermissions = useCallback(async () => {
    try {
      const result = await navigator.permissions.query({ name: 'microphone' });
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: result.state });
      
      // Listen for permission changes
      result.addEventListener('change', () => {
        dispatch({ type: 'SET_PERMISSION_STATUS', payload: result.state });
      });
      
      return result.state;
    } catch (error) {
      console.error('Failed to check microphone permissions:', error);
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'prompt' });
      return 'prompt';
    }
  }, []);

  const requestPermissions = useCallback(async () => {
    try {
      dispatch({ type: 'SET_ERROR', payload: null });
      
      const constraints = {
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: settings.echoCancellation,
          noiseSuppression: settings.noiseReduction,
          autoGainControl: settings.autoGainControl,
          latency: 0.01
        },
        video: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      dispatch({ type: 'SET_STREAM', payload: stream });
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'granted' });
      
      return stream;
    } catch (error) {
      console.error('Microphone permission denied:', error);
      
      let errorMessage = 'Failed to access microphone: ';
      
      if (error.name === 'NotAllowedError') {
        errorMessage += 'Permission denied. Please allow microphone access.';
        dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'denied' });
      } else if (error.name === 'NotFoundError') {
        errorMessage += 'No microphone found.';
      } else if (error.name === 'NotReadableError') {
        errorMessage += 'Microphone is in use by another application.';
      } else {
        errorMessage += error.message || 'Unknown error occurred.';
      }
      
      dispatch({ type: 'SET_ERROR', payload: errorMessage });
      throw new Error(errorMessage);
    }
  }, [settings.echoCancellation, settings.noiseReduction, settings.autoGainControl]);

  const initializeAudioContext = useCallback(async () => {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      audioContextRef.current = new AudioContextClass({
        sampleRate: 48000,
        latencyHint: 'interactive'
      });

      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }

      console.log('Audio context initialized:', {
        sampleRate: audioContextRef.current.sampleRate,
        state: audioContextRef.current.state
      });

      return audioContextRef.current;
    } catch (error) {
      console.error('Failed to initialize audio context:', error);
      throw error;
    }
  }, []);

  const setupAudioPipeline = useCallback(async (stream) => {
    try {
      const audioContext = audioContextRef.current || await initializeAudioContext();
      
      // Create audio source
      sourceRef.current = audioContext.createMediaStreamSource(stream);
      
      // Create analyser for visualization
      analyserRef.current = audioContext.createAnalyser();
      analyserRef.current.fftSize = 2048;
      analyserRef.current.smoothingTimeConstant = 0.8;
      
      // Create gain node
      const gainNode = audioContext.createGain();
      gainNode.gain.value = settings.microphoneGain || 1.0;
      
      // Try to use AudioWorklet, fallback to ScriptProcessor
      try {
        await setupAudioWorklet(audioContext);
      } catch (workletError) {
        console.warn('AudioWorklet not supported, using ScriptProcessor fallback');
        setupScriptProcessor(audioContext);
      }
      
      // Connect the pipeline
      sourceRef.current
        .connect(gainNode)
        .connect(analyserRef.current);
      
      if (workletNodeRef.current) {
        analyserRef.current.connect(workletNodeRef.current);
      } else if (processorRef.current) {
        analyserRef.current.connect(processorRef.current);
      }
      
      startVisualization();
      
    } catch (error) {
      console.error('Failed to setup audio pipeline:', error);
      throw error;
    }
  }, [settings.microphoneGain]);

  const setupAudioWorklet = async (audioContext) => {
    // Load AudioWorklet processor
    const workletUrl = new URL('/src/services/audio-worklet-processor.js', import.meta.url);
    await audioContext.audioWorklet.addModule(workletUrl);
    
    // Create AudioWorklet node
    workletNodeRef.current = new AudioWorkletNode(audioContext, 'voice-note-processor', {
      processorOptions: {
        sampleRate: 16000,
        vadThreshold: 0.01
      }
    });
    
    // Handle messages from worklet
    workletNodeRef.current.port.onmessage = (event) => {
      const { type, data } = event.data;
      
      switch (type) {
        case 'audioData':
          // Forward to registered callbacks
          audioCallbacksRef.current.forEach(callback => {
            callback({
              data: data.audio,
              sampleRate: data.sampleRate,
              timestamp: Date.now(),
              level: data.level
            });
          });
          break;
        
        case 'stats':
          dispatch({ type: 'UPDATE_STATS', payload: data });
          break;
      }
    };
  };

  const setupScriptProcessor = (audioContext) => {
    processorRef.current = audioContext.createScriptProcessor(4096, 1, 1);
    
    processorRef.current.onaudioprocess = (event) => {
      const inputBuffer = event.inputBuffer;
      const channelData = inputBuffer.getChannelData(0);
      
      // Calculate audio level
      const level = calculateAudioLevel(channelData);
      dispatch({ type: 'SET_AUDIO_LEVEL', payload: level });
      
      // Forward to callbacks
      audioCallbacksRef.current.forEach(callback => {
        callback({
          data: new Float32Array(channelData),
          sampleRate: inputBuffer.sampleRate,
          timestamp: Date.now(),
          level: level
        });
      });
    };
    
    processorRef.current.connect(audioContext.destination);
  };

  const calculateAudioLevel = (audioData) => {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  };

  const startVisualization = () => {
    const updateVisualization = () => {
      if (analyserRef.current) {
        const bufferLength = analyserRef.current.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyserRef.current.getByteFrequencyData(dataArray);
        
        // Calculate average level for visualization
        const average = dataArray.reduce((a, b) => a + b) / bufferLength;
        dispatch({ type: 'SET_AUDIO_LEVEL', payload: average / 255 });
      }
      
      if (state.isCapturing) {
        animationFrameRef.current = requestAnimationFrame(updateVisualization);
      }
    };
    
    updateVisualization();
  };

  const startCapture = useCallback(async () => {
    try {
      if (state.isCapturing) return;
      
      dispatch({ type: 'SET_ERROR', payload: null });
      
      let stream = state.stream;
      if (!stream) {
        stream = await requestPermissions();
      }
      
      await setupAudioPipeline(stream);
      
      dispatch({ type: 'SET_CAPTURING', payload: true });
      sessionStartTimeRef.current = Date.now();
      
      console.log('Audio capture started');
      
    } catch (error) {
      console.error('Failed to start audio capture:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
      throw error;
    }
  }, [state.isCapturing, state.stream, requestPermissions, setupAudioPipeline]);

  const stopCapture = useCallback(async () => {
    try {
      dispatch({ type: 'SET_CAPTURING', payload: false });
      
      // Update session time
      if (sessionStartTimeRef.current) {
        const sessionTime = Date.now() - sessionStartTimeRef.current;
        dispatch({ type: 'UPDATE_STATS', payload: { sessionTime } });
      }
      
      await cleanup();
      
      console.log('Audio capture stopped');
      
    } catch (error) {
      console.error('Failed to stop audio capture:', error);
      dispatch({ type: 'SET_ERROR', payload: error.message });
    }
  }, [cleanup]);

  const addAudioCallback = useCallback((callback) => {
    audioCallbacksRef.current.push(callback);
    
    return () => {
      audioCallbacksRef.current = audioCallbacksRef.current.filter(cb => cb !== callback);
    };
  }, []);

  const getAnalyserData = useCallback(() => {
    if (!analyserRef.current) return null;
    
    const bufferLength = analyserRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    analyserRef.current.getByteFrequencyData(dataArray);
    
    return dataArray;
  }, []);

  const value = {
    ...state,
    startCapture,
    stopCapture,
    checkPermissions,
    requestPermissions,
    addAudioCallback,
    getAnalyserData
  };

  return (
    <AudioContext.Provider value={value}>
      {children}
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return context;
};