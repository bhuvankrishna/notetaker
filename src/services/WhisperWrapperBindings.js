/**
 * React Web App Whisper.cpp WASM Wrapper using C++ Bindings
 * This wrapper uses the C++ binding approach instead of raw Emscripten functions
 */

export class WhisperWrapperBindings {
  constructor() {
    this.module = null;
    this.whisperProcessor = null;
    this.modelLoaded = false;
    this.isProcessing = false;
    this.initializationPromise = null;
    
    // Configuration
    this.config = {
      modelPath: '',
      language: 'en',
      translate: false,
      threads: Math.min(4, navigator.hardwareConcurrency || 4),
      temperature: 0.0,
      maxAudioLength: 30, // seconds
      sampleRate: 16000   // Whisper expects 16kHz
    };
    
    // Performance tracking
    this.stats = {
      totalProcessingTime: 0,
      processedSegments: 0,
      averageRTF: 0,
      lastProcessingTime: 0,
      modelLoaded: false,
      isProcessing: false
    };
    
    // Event handlers
    this.onReady = null;
    this.onError = null;
    this.onProgress = null;
  }
  
  /**
   * Initialize the Whisper WASM module using C++ bindings
   */
  async initialize(modelPath, options = {}) {
    // Prevent multiple initialization attempts
    if (this.initializationPromise) {
      return this.initializationPromise;
    }
    
    if (this.module && this.modelLoaded) {
      console.log('[WhisperWrapperBindings] Already initialized');
      return true;
    }
    
    this.initializationPromise = this._doInitialize(modelPath, options);
    return this.initializationPromise;
  }
  
  async _doInitialize(modelPath, options = {}) {
    try {
      console.log('[WhisperWrapperBindings] Initializing WASM module with bindings...');
      
      // Update configuration
      this.config = { ...this.config, ...options, modelPath };
      
      // Load the compiled Emscripten module with C++ bindings
      await this._loadWasmModule();
      
      // Create WhisperProcessor instance
      this.whisperProcessor = new this.module.WhisperProcessor();
      
      // Initialize with model
      const success = this.whisperProcessor.initialize(modelPath);
      if (!success) {
        throw new Error('Failed to initialize Whisper processor with model');
      }
      
      this.modelLoaded = true;
      this.stats.modelLoaded = true;
      
      console.log('[WhisperWrapperBindings] Initialization completed successfully');
      
      if (this.onReady) {
        this.onReady();
      }
      
      return true;
      
    } catch (error) {
      console.error('[WhisperWrapperBindings] Initialization failed:', error);
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }
  
  async _loadWasmModule() {
    return new Promise((resolve, reject) => {
      // Check if module is already loaded
      if (this.module) {
        resolve();
        return;
      }
      
      const script = document.createElement('script');
      script.src = '/wasm/whisper-bindings.js';
      
      let resolved = false;
      
      script.onload = () => {
        console.log('[WhisperWrapperBindings] WASM bindings script loaded');
        
        const checkModule = () => {
          // Look for the module factory
          const moduleFactory = window.WhisperModule || window.Module;
          
          if (typeof moduleFactory === 'function') {
            // Initialize the module
            moduleFactory().then((module) => {
              if (!resolved) {
                resolved = true;
                this.module = module;
                console.log('[WhisperWrapperBindings] WASM module initialized');
                resolve();
              }
            }).catch((error) => {
              if (!resolved) {
                resolved = true;
                console.error('[WhisperWrapperBindings] Module initialization failed:', error);
                reject(error);
              }
            });
          } else if (moduleFactory && typeof moduleFactory === 'object') {
            // Module is already an object
            if (!resolved) {
              resolved = true;
              this.module = moduleFactory;
              console.log('[WhisperWrapperBindings] WASM module found as object');
              resolve();
            }
          } else {
            // Keep checking
            if (Date.now() - startTime < 10000) {
              setTimeout(checkModule, 100);
            } else if (!resolved) {
              resolved = true;
              reject(new Error('WASM module factory not available after timeout'));
            }
          }
        };
        
        const startTime = Date.now();
        setTimeout(checkModule, 100);
      };
      
      script.onerror = (error) => {
        console.error('[WhisperWrapperBindings] Failed to load WASM script:', error);
        if (!resolved) {
          resolved = true;
          reject(error);
        }
      };
      
      // Overall timeout
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          reject(new Error('WASM loading timeout'));
        }
      }, 15000);
      
      document.head.appendChild(script);
    });
  }
  
  /**
   * Check if the wrapper is ready for transcription
   */
  isReady() {
    return this.module && this.whisperProcessor && this.modelLoaded;
  }
  
  /**
   * Transcribe audio data using C++ bindings
   */
  async transcribe(audioData, options = {}) {
    if (!this.isReady()) {
      throw new Error('WhisperWrapperBindings not ready - call initialize() first');
    }
    
    if (this.isProcessing) {
      throw new Error('Already processing audio');
    }
    
    this.isProcessing = true;
    this.stats.isProcessing = true;
    const startTime = performance.now();
    
    try {
      console.log(`[WhisperWrapperBindings] Transcribing ${audioData.length} samples`);
      
      // Ensure audio is Float32Array
      const samples = audioData instanceof Float32Array ? audioData : new Float32Array(audioData);
      
      // Convert to VectorFloat for the C++ binding
      const audioVector = new this.module.VectorFloat();
      for (let i = 0; i < samples.length; i++) {
        audioVector.push_back(samples[i]);
      }
      
      // Call the C++ transcribe method
      const resultText = this.whisperProcessor.transcribe(audioVector);
      
      // Clean up the vector
      audioVector.delete();
      
      if (resultText.startsWith('Error:')) {
        throw new Error(resultText);
      }
      
      const processingTime = performance.now() - startTime;
      const audioDuration = samples.length / this.config.sampleRate;
      const realTimeFactor = audioDuration > 0 ? processingTime / (audioDuration * 1000) : 0;
      
      // Update stats
      this.stats.totalProcessingTime += processingTime;
      this.stats.processedSegments++;
      this.stats.averageRTF = (this.stats.averageRTF * (this.stats.processedSegments - 1) + realTimeFactor) / this.stats.processedSegments;
      this.stats.lastProcessingTime = processingTime;
      
      console.log(`[WhisperWrapperBindings] Transcription completed: "${resultText.trim()}" (${processingTime.toFixed(0)}ms, RTF: ${realTimeFactor.toFixed(2)}x)`);
      
      return {
        text: resultText.trim(),
        segments: [{
          text: resultText.trim(),
          start: 0,
          end: audioDuration
        }],
        language: options.language || this.config.language,
        processingTime: processingTime,
        audioDuration: audioDuration,
        realTimeFactor: realTimeFactor
      };
      
    } catch (error) {
      console.error('[WhisperWrapperBindings] Transcription failed:', error);
      throw error;
    } finally {
      this.isProcessing = false;
      this.stats.isProcessing = false;
    }
  }
  
  /**
   * Simple voice activity detection
   */
  detectVoiceActivity(audioData, threshold = 0.01) {
    let energy = 0;
    for (let i = 0; i < audioData.length; i++) {
      energy += audioData[i] * audioData[i];
    }
    const rms = Math.sqrt(energy / audioData.length);
    return rms > threshold;
  }
  
  /**
   * Get performance statistics
   */
  getStats() {
    return {
      ...this.stats,
      config: this.config
    };
  }
  
  /**
   * Clean up resources
   */
  destroy() {
    if (this.whisperProcessor) {
      try {
        this.whisperProcessor.delete();
      } catch (error) {
        console.error('[WhisperWrapperBindings] Error destroying processor:', error);
      }
      this.whisperProcessor = null;
    }
    
    this.modelLoaded = false;
    this.stats.modelLoaded = false;
    this.module = null;
  }
}