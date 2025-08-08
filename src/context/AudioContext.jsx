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

  // Initialize and check permissions on mount
  useEffect(() => {
    const initPermissions = async () => {
      try {
        await checkPermissions();
      } catch (error) {
        // Silently handle permission check errors
      }
    };
    
    initPermissions();
    
    return () => {
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      // Cleanup error - continue silently
    }
  }, [state.stream]);

  const checkPermissions = useCallback(async () => {
    try {
      // Check if we're in a secure context first
      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'prompt' });
        return 'prompt';
      }
      
      // Check if getUserMedia is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'prompt' });
        return 'prompt';
      }
      
      const result = await navigator.permissions.query({ name: 'microphone' });
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: result.state });
      
      // Listen for permission changes
      result.addEventListener('change', () => {
        dispatch({ type: 'SET_PERMISSION_STATUS', payload: result.state });
      });
      
      return result.state;
    } catch (error) {
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'prompt' });
      return 'prompt';
    }
  }, []);

  const requestPermissions = useCallback(async () => {
    try {
      dispatch({ type: 'SET_ERROR', payload: null });
      
      // Check if we're on HTTPS or localhost
      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        throw new Error('HTTPS_REQUIRED: Microphone access requires HTTPS or localhost');
      }
      
      // Check if getUserMedia is available
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('GETUSERMEDIA_NOT_SUPPORTED: Your browser does not support microphone access');
      }
      
      const constraints = {
        audio: {
          sampleRate: { ideal: 16000, min: 8000, max: 48000 },
          channelCount: { ideal: 1 },
          echoCancellation: settings.echoCancellation !== false,
          noiseSuppression: settings.noiseReduction !== false,
          autoGainControl: settings.autoGainControl !== false,
          latency: { ideal: 0.01, max: 0.1 }
        },
        video: false
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      dispatch({ type: 'SET_STREAM', payload: stream });
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'granted' });
      
      return stream;
    } catch (error) {
      
      let errorMessage = 'Unable to get microphone access: ';
      let permissionStatus = 'denied';
      
      if (error.message?.includes('HTTPS_REQUIRED')) {
        errorMessage += 'This page must be served over HTTPS to access the microphone. Please use https:// or access via localhost.';
        permissionStatus = 'prompt';
      } else if (error.message?.includes('GETUSERMEDIA_NOT_SUPPORTED')) {
        errorMessage += 'Your browser does not support microphone access. Please update your browser or try a different one.';
        permissionStatus = 'prompt';
      } else if (error.name === 'NotAllowedError') {
        errorMessage += 'Permission denied. Click the microphone icon in your browser\'s address bar and allow access, then refresh the page.';
        permissionStatus = 'denied';
      } else if (error.name === 'NotFoundError') {
        errorMessage += 'No microphone found. Please connect a microphone and refresh the page.';
        permissionStatus = 'prompt';
      } else if (error.name === 'NotReadableError') {
        errorMessage += 'Microphone is in use by another application. Please close other applications using the microphone and try again.';
        permissionStatus = 'prompt';
      } else if (error.name === 'OverconstrainedError') {
        errorMessage += 'Your microphone does not support the required audio settings. The application will try with default settings.';
        // Try again with more relaxed constraints
        try {
          const fallbackConstraints = { audio: true, video: false };
          const stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
          dispatch({ type: 'SET_STREAM', payload: stream });
          dispatch({ type: 'SET_PERMISSION_STATUS', payload: 'granted' });
          return stream;
        } catch (fallbackError) {
          errorMessage += ' Fallback attempt also failed: ' + fallbackError.message;
        }
        permissionStatus = 'denied';
      } else if (error.name === 'SecurityError') {
        errorMessage += 'Access blocked due to security restrictions. Make sure you\'re on a secure connection (HTTPS).';
        permissionStatus = 'denied';
      } else {
        errorMessage += error.message || 'An unknown error occurred. Please check your browser settings and try again.';
        permissionStatus = 'prompt';
      }
      
      dispatch({ type: 'SET_PERMISSION_STATUS', payload: permissionStatus });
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
      let workletSuccess = false;
      try {
        if (audioContext.audioWorklet && typeof audioContext.audioWorklet.addModule === 'function') {
          console.log('[AudioContext] Attempting to use AudioWorklet...');
          await setupAudioWorklet(audioContext);
          workletSuccess = true;
          console.log('[AudioContext] AudioWorklet setup successful');
        } else {
          console.log('[AudioContext] AudioWorklet not supported');
          throw new Error('AudioWorklet not supported');
        }
      } catch (workletError) {
        console.log('[AudioContext] AudioWorklet setup failed:', workletError.message, 'falling back to ScriptProcessor');
        // AudioWorklet setup failed, using ScriptProcessor fallback
        workletSuccess = false;
      }
      
      if (!workletSuccess) {
        console.log('[AudioContext] Setting up ScriptProcessor fallback');
        setupScriptProcessor(audioContext);
      }
      
      // Connect the pipeline
      sourceRef.current
        .connect(gainNode)
        .connect(analyserRef.current);
      
      if (workletSuccess && workletNodeRef.current) {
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
    try {
      // Load AudioWorklet processor
      const workletUrl = '/audio-worklet-processor.js';
      await audioContext.audioWorklet.addModule(workletUrl);
      
      // Create AudioWorklet node
      workletNodeRef.current = new AudioWorkletNode(audioContext, 'voice-note-audio-processor', {
        processorOptions: {
          inputSampleRate: audioContext.sampleRate,
          outputSampleRate: 16000,
          channels: 1,
          vadThreshold: 0.01,
          vadEnabled: true
        }
      });
      
      // Handle messages from worklet
      workletNodeRef.current.port.onmessage = (event) => {
        const { type, data } = event.data;
        console.log('[AudioContext] Received worklet message:', type, data ? 'with data' : 'no data');
        
        switch (type) {
          case 'audioData':
            // Update audio level for visualization
            dispatch({ type: 'SET_AUDIO_LEVEL', payload: data.audioLevel || 0 });
            break;
            
          case 'processedAudio':
            console.log('[AudioContext] Processing worklet audio data for', audioCallbacksRef.current.length, 'callbacks');
            // Forward processed audio to registered callbacks
            audioCallbacksRef.current.forEach(callback => {
              callback({
                data: data.audio,
                sampleRate: data.sampleRate,
                timestamp: Date.now(),
                level: calculateAudioLevel(data.audio)
              });
            });
            break;
        
          case 'performanceStats':
            dispatch({ type: 'UPDATE_STATS', payload: data });
            break;
            
          case 'error':
            dispatch({ type: 'SET_ERROR', payload: 'Audio processing error: ' + data });
            break;
        }
      };
      
      // Handle worklet node errors
      workletNodeRef.current.onprocessorerror = (event) => {
        // AudioWorklet processor failed, disconnect and fallback to ScriptProcessor
        if (workletNodeRef.current) {
          workletNodeRef.current.disconnect();
          workletNodeRef.current = null;
        }
        
        // Set up ScriptProcessor fallback
        const audioContext = audioContextRef.current;
        if (audioContext && analyserRef.current) {
          setupScriptProcessor(audioContext);
          if (processorRef.current) {
            analyserRef.current.connect(processorRef.current);
          }
        }
      };
      
    } catch (error) {
      // Clean up any partial setup
      if (workletNodeRef.current) {
        workletNodeRef.current.disconnect();
        workletNodeRef.current = null;
      }
      throw error;
    }
  };

  const setupScriptProcessor = (audioContext) => {
    processorRef.current = audioContext.createScriptProcessor(4096, 1, 1);
    
    processorRef.current.onaudioprocess = (event) => {
      const inputBuffer = event.inputBuffer;
      const channelData = inputBuffer.getChannelData(0);
      
      // Calculate audio level
      const level = calculateAudioLevel(channelData);
      dispatch({ type: 'SET_AUDIO_LEVEL', payload: level });
      
      if (level > 0.01) { // Only log when there's significant audio
        console.log('[AudioContext] ScriptProcessor audio level:', level, 'callbacks:', audioCallbacksRef.current.length);
      }
      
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
      
      
    } catch (error) {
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
      
      
    } catch (error) {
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