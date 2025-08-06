/**
 * Audio Manager
 * Handles audio capture, processing, and buffering for the React web app
 * Enhanced with AudioWorkletProcessor for high-performance real-time processing
 */

import { AudioFormatConverter } from './AudioFormatConverter.js';

export class AudioManager {
  constructor() {
    this.stream = null;
    this.audioContext = null;
    this.mediaRecorder = null;
    this.analyser = null;
    this.source = null;
    this.processor = null;
    this.workletNode = null;
    
    this.isCapturing = false;
    this.useAudioWorklet = true; // Prefer AudioWorklet over ScriptProcessorNode
    this.workletSupported = false;
    
    this.config = {
      sampleRate: 16000,
      channels: 1,
      bitsPerSample: 16,
      bufferSize: 4096,
      vadEnabled: true,
      noiseReduction: true,
      echoCancellation: true,
      autoGainControl: true,
      microphoneGain: 1.0,
      // AudioWorklet specific settings
      workletBufferSize: 4096,
      targetProcessingTime: 3.0, // 3ms max
      realTimeMultiplier: 2.5
    };
    
    this.audioBuffer = [];
    this.bufferMaxSize = 1024 * 1024; // 1MB buffer
    
    // Audio format converter for high-performance processing
    this.formatConverter = new AudioFormatConverter({
      inputSampleRate: 48000,
      outputSampleRate: this.config.sampleRate,
      inputChannels: this.config.channels,
      outputChannels: this.config.channels,
      bufferSize: this.config.bufferSize
    });
    
    // Performance monitoring
    this.performanceStats = {
      processedFrames: 0,
      totalProcessingTime: 0,
      maxProcessingTime: 0,
      averageProcessingTime: 0,
      bufferUnderruns: 0,
      bufferOverruns: 0,
      realTimeRatio: 0
    };
    
    // Callbacks
    this.onAudioData = null;
    this.onVoiceActivity = null;
    this.onError = null;
    this.onPerformanceUpdate = null;
  }

  async initialize() {
    try {
      console.log('[AudioManager] Initializing...');
      
      // Check for required APIs
      this.checkAPISupport();
      
      // Initialize audio context
      await this.initializeAudioContext();
      
      // Check AudioWorklet support and load processor
      await this.initializeAudioWorklet();
      
      console.log('[AudioManager] Initialized successfully');
      
    } catch (error) {
      console.error('[AudioManager] Initialization failed:', error);
      throw error;
    }
  }

  checkAPISupport() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('getUserMedia not supported');
    }
    
    if (!window.AudioContext && !window.webkitAudioContext) {
      throw new Error('Web Audio API not supported');
    }
    
    if (!window.MediaRecorder) {
      throw new Error('MediaRecorder API not supported');
    }
    
    // Check AudioWorklet support
    this.workletSupported = this.audioContext && 
                           typeof this.audioContext.audioWorklet !== 'undefined' &&
                           typeof this.audioContext.audioWorklet.addModule === 'function';
    
    console.log('[AudioManager] AudioWorklet supported:', this.workletSupported);
  }

  async initializeAudioContext() {
    try {
      // Create audio context with optimal settings for real-time processing
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.audioContext = new AudioContextClass({
        sampleRate: 48000, // Use native sample rate for better performance
        latencyHint: 'interactive'
      });
      
      // Resume context if suspended (required by browser policies)
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
      
      console.log('[AudioManager] Audio context initialized:', {
        sampleRate: this.audioContext.sampleRate,
        state: this.audioContext.state,
        baseLatency: this.audioContext.baseLatency,
        outputLatency: this.audioContext.outputLatency
      });
      
      // Update format converter with actual sample rate
      this.formatConverter.updateConfig({
        inputSampleRate: this.audioContext.sampleRate
      });
      
    } catch (error) {
      throw new Error(`Failed to initialize audio context: ${error.message}`);
    }
  }

  /**
   * Initialize AudioWorklet for high-performance audio processing
   */
  async initializeAudioWorklet() {
    try {
      if (!this.workletSupported || !this.useAudioWorklet) {
        console.log('[AudioManager] AudioWorklet not supported or disabled, using ScriptProcessorNode fallback');
        return;
      }

      console.log('[AudioManager] Loading AudioWorklet processor...');
      
      // Load the AudioWorklet processor module - updated path for React app
      const workletUrl = new URL('/src/services/audio-worklet-processor.js', window.location.origin);
      await this.audioContext.audioWorklet.addModule(workletUrl);
      
      console.log('[AudioManager] AudioWorklet processor loaded successfully');
      
    } catch (error) {
      console.warn('[AudioManager] AudioWorklet initialization failed, falling back to ScriptProcessorNode:', error);
      this.useAudioWorklet = false;
      this.workletSupported = false;
    }
  }

  async startCapture() {
    try {
      if (this.isCapturing) {
        throw new Error('Already capturing audio');
      }

      console.log('[AudioManager] Starting audio capture...');
      
      // Get microphone stream
      await this.getMicrophoneStream();
      
      // Set up audio processing pipeline
      await this.setupAudioPipeline();
      
      // Start processing
      this.startProcessing();
      
      this.isCapturing = true;
      console.log('[AudioManager] Audio capture started successfully');
      
    } catch (error) {
      console.error('[AudioManager] Failed to start capture:', error);
      await this.cleanup();
      throw error;
    }
  }

  async getMicrophoneStream() {
    try {
      const constraints = {
        audio: {
          sampleRate: this.config.sampleRate,
          channelCount: this.config.channels,
          echoCancellation: this.config.echoCancellation,
          noiseSuppression: this.config.noiseReduction,
          autoGainControl: this.config.autoGainControl,
          // Advanced constraints
          latency: 0.01, // 10ms latency
          volume: this.config.microphoneGain
        },
        video: false
      };
      
      console.log('[AudioManager] Requesting microphone access with constraints:', constraints);
      
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      
      // Log actual stream settings
      const audioTrack = this.stream.getAudioTracks()[0];
      const settings = audioTrack.getSettings();
      console.log('[AudioManager] Actual stream settings:', settings);
      
      // Monitor stream state
      audioTrack.addEventListener('ended', () => {
        console.log('[AudioManager] Audio track ended');
        this.handleStreamEnded();
      });
      
    } catch (error) {
      console.error('[AudioManager] Microphone access failed:', error);
      
      let errorMessage = 'Failed to access microphone: ';
      
      if (error.name === 'NotAllowedError') {
        errorMessage += 'Permission denied. Please allow microphone access in your browser settings.';
      } else if (error.name === 'NotFoundError') {
        errorMessage += 'No microphone found. Please check that a microphone is connected.';
      } else if (error.name === 'NotReadableError') {
        errorMessage += 'Microphone is already in use by another application.';
      } else if (error.name === 'OverconstrainedError') {
        errorMessage += 'Audio constraints could not be satisfied by the available microphone.';
      } else if (error.name === 'SecurityError') {
        errorMessage += 'Access blocked due to security restrictions.';
      } else if (error.name === 'TypeError') {
        errorMessage += 'Invalid audio constraints specified.';
      } else {
        errorMessage += error.message || 'Unknown error occurred.';
      }
      
      throw new Error(errorMessage);
    }
  }

  async setupAudioPipeline() {
    try {
      // Create media stream source
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      
      // Create analyser for visualization
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.8;
      
      // Create gain node for volume control
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = this.config.microphoneGain;
      
      // Choose processing method based on AudioWorklet support
      if (this.workletSupported && this.useAudioWorklet) {
        await this.setupAudioWorkletPipeline();
      } else {
        this.setupScriptProcessorPipeline();
      }
      
      console.log('[AudioManager] Audio pipeline set up successfully with', 
                 this.workletSupported && this.useAudioWorklet ? 'AudioWorklet' : 'ScriptProcessorNode');
      
    } catch (error) {
      throw new Error(`Failed to setup audio pipeline: ${error.message}`);
    }
  }

  /**
   * Setup AudioWorklet-based processing pipeline (preferred)
   */
  async setupAudioWorkletPipeline() {
    try {
      // Create AudioWorkletNode
      this.workletNode = new AudioWorkletNode(this.audioContext, 'voice-note-audio-processor', {
        processorOptions: {
          inputSampleRate: this.audioContext.sampleRate,
          outputSampleRate: this.config.sampleRate,
          channels: this.config.channels,
          bufferSize: this.config.workletBufferSize,
          vadThreshold: 0.01,
          vadEnabled: this.config.vadEnabled
        }
      });
      
      // Handle messages from AudioWorklet
      this.workletNode.port.onmessage = (event) => {
        this.handleWorkletMessage(event.data);
      };
      
      // Connect the pipeline
      this.source
        .connect(this.gainNode)
        .connect(this.analyser)
        .connect(this.workletNode)
        .connect(this.audioContext.destination);
      
      console.log('[AudioManager] AudioWorklet pipeline configured');
      
    } catch (error) {
      console.error('[AudioManager] AudioWorklet pipeline setup failed:', error);
      this.useAudioWorklet = false;
      throw error;
    }
  }

  /**
   * Setup ScriptProcessorNode-based processing pipeline (fallback)
   */
  setupScriptProcessorPipeline() {
    // Create script processor for audio data extraction
    this.processor = this.audioContext.createScriptProcessor(
      this.config.bufferSize,
      this.config.channels,
      this.config.channels
    );
    
    this.processor.onaudioprocess = (event) => {
      this.processAudioDataLegacy(event);
    };
    
    // Connect the pipeline
    this.source
      .connect(this.gainNode)
      .connect(this.analyser)
      .connect(this.processor)
      .connect(this.audioContext.destination);
    
    console.log('[AudioManager] ScriptProcessorNode pipeline configured');
  }

  /**
   * Handle messages from AudioWorklet processor
   */
  handleWorkletMessage(message) {
    try {
      switch (message.type) {
        case 'audioData':
          this.handleWorkletAudioData(message.data);
          break;
          
        case 'processedAudio':
          this.handleWorkletProcessedAudio(message.data);
          break;
          
        case 'performanceStats':
          this.handleWorkletPerformanceStats(message.data);
          break;
          
        case 'error':
          console.error('[AudioManager] AudioWorklet error:', message.error);
          if (this.onError) {
            this.onError(new Error(message.error));
          }
          break;
          
        default:
          console.log('[AudioManager] Unknown worklet message:', message.type);
      }
    } catch (error) {
      console.error('[AudioManager] Error handling worklet message:', error);
    }
  }

  /**
   * Handle real-time audio data from AudioWorklet
   */
  handleWorkletAudioData(data) {
    // Update visualization
    if (this.onAudioData) {
      this.onAudioData({
        data: null, // Raw data not sent for performance
        sampleRate: this.audioContext.sampleRate,
        timestamp: Date.now(),
        level: data.audioLevel
      });
    }
    
    // Handle voice activity
    if (this.onVoiceActivity) {
      this.onVoiceActivity(data.voiceActivity, data.voiceConfidence);
    }
  }

  /**
   * Handle processed audio data from AudioWorklet
   */
  handleWorkletProcessedAudio(data) {
    // Add processed audio to buffer
    this.addToBuffer(data.audio);
    
    // Call audio data callback with processed data
    if (this.onAudioData) {
      this.onAudioData({
        data: data.audio,
        sampleRate: data.sampleRate,
        timestamp: Date.now(),
        level: this.calculateAudioLevel(data.audio)
      });
    }
  }

  /**
   * Handle performance statistics from AudioWorklet
   */
  handleWorkletPerformanceStats(stats) {
    this.performanceStats = {
      ...this.performanceStats,
      ...stats,
      lastUpdate: Date.now()
    };
    
    if (this.onPerformanceUpdate) {
      this.onPerformanceUpdate(this.performanceStats);
    }
    
    // Log performance warnings
    if (stats.averageProcessingTime > this.config.targetProcessingTime) {
      console.warn('[AudioManager] Processing time exceeds target:', 
                  `${stats.averageProcessingTime.toFixed(2)}ms > ${this.config.targetProcessingTime}ms`);
    }
    
    if (stats.realTimeRatio < this.config.realTimeMultiplier) {
      console.warn('[AudioManager] Real-time ratio below target:', 
                  `${stats.realTimeRatio.toFixed(2)}x < ${this.config.realTimeMultiplier}x`);
    }
  }

  /**
   * Legacy audio processing for ScriptProcessorNode fallback
   */
  processAudioDataLegacy(event) {
    const startTime = performance.now();
    
    try {
      const inputBuffer = event.inputBuffer;
      const channelData = inputBuffer.getChannelData(0); // Get first channel
      
      // Use format converter for high-performance processing
      const conversionResult = this.formatConverter.convert(channelData, {
        sampleRate: inputBuffer.sampleRate,
        channels: 1
      });
      
      const processedData = conversionResult.data;
      
      // Add to buffer
      this.addToBuffer(processedData);
      
      // Calculate audio level for visualization
      const audioLevel = this.calculateAudioLevel(processedData);
      
      // Voice activity detection (simple energy-based for now)
      const isVoice = this.detectVoiceActivity(processedData, audioLevel);
      
      // Update performance stats
      const processingTime = performance.now() - startTime;
      this.updatePerformanceStats(processingTime);
      
      // Call callbacks
      if (this.onAudioData) {
        this.onAudioData({
          data: processedData,
          sampleRate: this.config.sampleRate,
          timestamp: Date.now(),
          level: audioLevel
        });
      }
      
      if (this.onVoiceActivity) {
        this.onVoiceActivity(isVoice, audioLevel);
      }
      
    } catch (error) {
      console.error('[AudioManager] Error processing audio data:', error);
      if (this.onError) {
        this.onError(error);
      }
    }
  }

  /**
   * Update performance statistics for legacy processing
   */
  updatePerformanceStats(processingTime) {
    this.performanceStats.processedFrames++;
    this.performanceStats.totalProcessingTime += processingTime;
    this.performanceStats.averageProcessingTime = 
      this.performanceStats.totalProcessingTime / this.performanceStats.processedFrames;
    this.performanceStats.maxProcessingTime = 
      Math.max(this.performanceStats.maxProcessingTime, processingTime);
    
    // Calculate real-time ratio
    const frameTime = this.config.bufferSize / this.audioContext.sampleRate * 1000;
    this.performanceStats.realTimeRatio = frameTime / processingTime;
    
    // Call performance update callback every 100 frames
    if (this.performanceStats.processedFrames % 100 === 0 && this.onPerformanceUpdate) {
      this.onPerformanceUpdate(this.performanceStats);
    }
  }

  /**
   * Legacy resampling function (kept for backwards compatibility)
   * The AudioFormatConverter provides better performance
   */
  resampleAudio(inputData, inputSampleRate, outputSampleRate) {
    // Use format converter for better performance
    const result = this.formatConverter.convert(inputData, {
      sampleRate: inputSampleRate,
      channels: 1
    });
    return result.data;
  }

  calculateAudioLevel(audioData) {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  }

  detectVoiceActivity(audioData, audioLevel) {
    if (!this.config.vadEnabled) {
      return true; // Always consider as voice if VAD is disabled
    }
    
    // Simple energy-based VAD
    const threshold = 0.01; // Adjust based on testing
    return audioLevel > threshold;
  }

  addToBuffer(audioData) {
    // Add to circular buffer
    this.audioBuffer.push(...audioData);
    
    // Maintain buffer size
    if (this.audioBuffer.length > this.bufferMaxSize) {
      const excess = this.audioBuffer.length - this.bufferMaxSize;
      this.audioBuffer.splice(0, excess);
    }
  }

  startProcessing() {
    // Additional processing can be started here
    console.log('[AudioManager] Audio processing started');
  }

  async stopCapture() {
    try {
      console.log('[AudioManager] Stopping audio capture...');
      
      this.isCapturing = false;
      await this.cleanup();
      
      console.log('[AudioManager] Audio capture stopped');
      
    } catch (error) {
      console.error('[AudioManager] Error stopping capture:', error);
      throw error;
    }
  }

  async cleanup() {
    try {
      // Disconnect AudioWorklet node
      if (this.workletNode) {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
        this.workletNode = null;
      }
      
      // Disconnect audio nodes
      if (this.processor) {
        this.processor.disconnect();
        this.processor.onaudioprocess = null;
        this.processor = null;
      }
      
      if (this.analyser) {
        this.analyser.disconnect();
        this.analyser = null;
      }
      
      if (this.gainNode) {
        this.gainNode.disconnect();
        this.gainNode = null;
      }
      
      if (this.source) {
        this.source.disconnect();
        this.source = null;
      }
      
      // Stop media stream
      if (this.stream) {
        this.stream.getTracks().forEach(track => {
          track.stop();
        });
        this.stream = null;
      }
      
      // Reset format converter
      if (this.formatConverter) {
        this.formatConverter.reset();
      }
      
      // Close audio context (optional, might be reused)
      // if (this.audioContext && this.audioContext.state !== 'closed') {
      //   await this.audioContext.close();
      // }
      
      // Clear buffer
      this.audioBuffer = [];
      
      console.log('[AudioManager] Cleanup completed');
      
    } catch (error) {
      console.error('[AudioManager] Error during cleanup:', error);
    }
  }

  async updateConfig(newConfig) {
    try {
      console.log('[AudioManager] Updating configuration:', newConfig);
      
      const wasCapturing = this.isCapturing;
      
      // Stop capture if running
      if (wasCapturing) {
        await this.stopCapture();
      }
      
      // Update configuration
      this.config = { ...this.config, ...newConfig };
      
      // Update format converter configuration
      if (this.formatConverter) {
        this.formatConverter.updateConfig({
          outputSampleRate: this.config.sampleRate,
          bufferSize: this.config.bufferSize
        });
      }
      
      // Update AudioWorklet configuration if available
      if (this.workletNode && this.workletNode.port) {
        this.updateWorkletConfig({
          vadThreshold: this.config.vadThreshold,
          vadEnabled: this.config.vadEnabled,
          bufferSize: this.config.workletBufferSize
        });
      }
      
      // Restart capture if it was running
      if (wasCapturing) {
        await this.startCapture();
      }
      
      console.log('[AudioManager] Configuration updated successfully');
      
    } catch (error) {
      console.error('[AudioManager] Failed to update configuration:', error);
      throw error;
    }
  }

  getStatus() {
    return {
      isCapturing: this.isCapturing,
      config: this.config,
      bufferSize: this.audioBuffer.length,
      useAudioWorklet: this.useAudioWorklet,
      workletSupported: this.workletSupported,
      performanceStats: this.performanceStats,
      audioContext: this.audioContext ? {
        state: this.audioContext.state,
        sampleRate: this.audioContext.sampleRate,
        baseLatency: this.audioContext.baseLatency,
        outputLatency: this.audioContext.outputLatency
      } : null,
      stream: this.stream ? {
        active: this.stream.active,
        tracks: this.stream.getAudioTracks().length
      } : null,
      formatConverter: this.formatConverter ? this.formatConverter.getStats() : null
    };
  }

  /**
   * Send configuration to AudioWorklet processor
   */
  updateWorkletConfig(config) {
    if (this.workletNode && this.workletNode.port) {
      this.workletNode.port.postMessage({
        type: 'configure',
        data: config
      });
    }
  }

  /**
   * Get performance statistics from AudioWorklet
   */
  getWorkletStats() {
    if (this.workletNode && this.workletNode.port) {
      this.workletNode.port.postMessage({
        type: 'getStats'
      });
    }
    return this.performanceStats;
  }

  /**
   * Reset AudioWorklet processor
   */
  resetWorkletProcessor() {
    if (this.workletNode && this.workletNode.port) {
      this.workletNode.port.postMessage({
        type: 'reset'
      });
    }
  }

  getAnalyserData() {
    if (!this.analyser) {
      return null;
    }
    
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);
    
    return dataArray;
  }

  getAudioBuffer(maxLength = null) {
    if (!maxLength || maxLength >= this.audioBuffer.length) {
      return new Float32Array(this.audioBuffer);
    }
    
    const startIndex = Math.max(0, this.audioBuffer.length - maxLength);
    return new Float32Array(this.audioBuffer.slice(startIndex));
  }

  handleStreamEnded() {
    console.log('[AudioManager] Stream ended unexpectedly');
    this.isCapturing = false;
    
    if (this.onError) {
      this.onError(new Error('Audio stream ended unexpectedly'));
    }
  }
}