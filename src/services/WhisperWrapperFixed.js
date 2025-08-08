/**
 * Fixed Whisper.cpp WASM Wrapper
 * Uses the existing Emscripten WASM files with proper runtime initialization
 */

export class WhisperWrapperFixed {
  constructor() {
    this.module = null;
    this.modelLoaded = false;
    this.contextId = 0;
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
   * Initialize the Whisper WASM module
   */
  async initialize(modelPath, options = {}) {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }
    
    if (this.module && this.modelLoaded) {
      console.log('[WhisperWrapperFixed] Already initialized');
      return true;
    }
    
    this.initializationPromise = this._doInitialize(modelPath, options);
    return this.initializationPromise;
  }
  
  async _doInitialize(modelPath, options = {}) {
    try {
      console.log('[WhisperWrapperFixed] Initializing WASM module...');
      
      // Update configuration
      this.config = { ...this.config, ...options, modelPath };
      
      // Load the WASM module
      await this._loadWasmModule();
      
      // Wait for module to be fully ready
      if (this.module.ready) {
        await this.module.ready;
      }
      
      // Give extra time for the module to initialize
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // Verify required functions are available
      await this._verifyModuleFunctions();
      
      // Load the model
      await this.loadModel(modelPath);
      
      console.log('[WhisperWrapperFixed] Initialization completed successfully');
      
      if (this.onReady) {
        this.onReady();
      }
      
      return true;
      
    } catch (error) {
      console.error('[WhisperWrapperFixed] Initialization failed:', error);
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }
  
  async _loadWasmModule() {
    return new Promise((resolve, reject) => {
      // Check if module is already loaded globally
      if (window.Module && this._hasRequiredFunctions(window.Module)) {
        this.module = window.Module;
        console.log('[WhisperWrapperFixed] Using existing global Module');
        resolve();
        return;
      }
      
      // Configure module before loading to disable workers
      window.Module = {
        locateFile: function(path) {
          console.log('[WhisperWrapperFixed] locateFile called with:', path);
          if (path.endsWith('.wasm')) {
            return '/wasm/whisper.wasm';
          }
          if (path.endsWith('.worker.js')) {
            return '/wasm/libwhisper.worker.js';
          }
          return '/wasm/' + path;
        },
        noExitRuntime: true,
        noInitialRun: false,
        ENVIRONMENT_IS_PTHREAD: false,
        PTHREAD_POOL_SIZE: 0,
        print: function(text) {
          console.log('[Whisper WASM]', text);
        },
        printErr: function(text) {
          console.error('[Whisper WASM]', text);
        },
        onAbort: function(what) {
          console.error('[Whisper WASM] ABORT:', what);
        }
      };
      
      // Load the simpler WASM module first
      const script = document.createElement('script');
      script.src = '/wasm/whisper.js';
      
      let resolved = false;
      const timeout = 15000; // 15 second timeout
      
      script.onload = () => {
        console.log('[WhisperWrapperFixed] WASM script loaded, waiting for module...');
        
        const checkModule = () => {
          // Check for the global Module that the whisper.js file creates
          const module = window.Module;
          
          if (module && typeof module === 'object') {
            // Wait for the module to be fully initialized
            const isReady = this._hasRequiredFunctions(module) && 
                           (module.runtimeInitialized || module._ready);
            
            if (isReady) {
              if (!resolved) {
                resolved = true;
                this.module = module;
                console.log('[WhisperWrapperFixed] WASM module ready');
                resolve();
              }
            } else {
              // Wait longer, module might still be initializing
              if (Date.now() - startTime < timeout) {
                setTimeout(checkModule, 500);
              } else if (!resolved) {
                resolved = true;
                console.error('[WhisperWrapperFixed] Module available but not ready:', {
                  hasFunctions: this._hasRequiredFunctions(module),
                  runtimeInitialized: module.runtimeInitialized,
                  _ready: module._ready
                });
                reject(new Error('WASM module found but not ready after timeout'));
              }
            }
          } else {
            // Keep checking for module
            if (Date.now() - startTime < timeout) {
              setTimeout(checkModule, 300);
            } else if (!resolved) {
              resolved = true;
              reject(new Error('WASM module not found after timeout'));
            }
          }
        };
        
        const startTime = Date.now();
        setTimeout(checkModule, 100);
      };
      
      script.onerror = (error) => {
        console.error('[WhisperWrapperFixed] Failed to load WASM script:', error);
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
      }, timeout);
      
      document.head.appendChild(script);
    });
  }
  
  _hasRequiredFunctions(module) {
    if (!module) return false;
    
    // Check for essential functions - be more lenient
    const essentialFunctions = ['ccall'];
    for (const func of essentialFunctions) {
      if (typeof module[func] !== 'function') {
        console.log('[WhisperWrapperFixed] Missing essential function:', func);
        return false;
      }
    }
    
    // Check for memory arrays - might be available after runtime initialization
    const requiredArrays = ['HEAPU8'];
    for (const arr of requiredArrays) {
      if (!module[arr]) {
        console.log('[WhisperWrapperFixed] Missing array:', arr);
        return false;
      }
    }
    
    return true;
  }
  
  async _verifyModuleFunctions() {
    const requiredFunctions = ['ccall', '_malloc', '_free', 'HEAPU8', 'HEAPF32', 'UTF8ToString'];
    const missingFunctions = [];
    
    for (const func of requiredFunctions) {
      if (func.startsWith('HEAP') || func === 'UTF8ToString') {
        if (!this.module[func]) {
          missingFunctions.push(func);
        }
      } else if (typeof this.module[func] !== 'function') {
        missingFunctions.push(func);
      }
    }
    
    if (missingFunctions.length > 0) {
      console.error('[WhisperWrapperFixed] Missing WASM functions:', missingFunctions);
      console.error('[WhisperWrapperFixed] Available module properties:', Object.keys(this.module));
      throw new Error(`WASM module missing required functions: ${missingFunctions.join(', ')}`);
    }
    
    console.log('[WhisperWrapperFixed] All required WASM functions verified');
  }
  
  /**
   * Load a Whisper model
   */
  async loadModel(modelPath) {
    try {
      console.log('[WhisperWrapperFixed] Loading model:', modelPath);
      
      if (this.contextId > 0) {
        // Free existing model
        try {
          this.module.ccall('whisper_free_context', 'void', ['number'], [this.contextId]);
        } catch (error) {
          console.warn('[WhisperWrapperFixed] Warning freeing old context:', error);
        }
        this.contextId = 0;
        this.modelLoaded = false;
      }
      
      // Fetch the model file
      console.log('[WhisperWrapperFixed] Fetching model file...');
      const modelResponse = await fetch(modelPath);
      if (!modelResponse.ok) {
        throw new Error(`Failed to fetch model: ${modelResponse.status} ${modelResponse.statusText}`);
      }
      
      const modelArrayBuffer = await modelResponse.arrayBuffer();
      const modelData = new Uint8Array(modelArrayBuffer);
      
      console.log(`[WhisperWrapperFixed] Model loaded: ${modelData.length} bytes`);
      
      // Allocate memory for the model in WASM heap
      const modelPtr = this.module._malloc(modelData.length);
      if (!modelPtr) {
        throw new Error('Failed to allocate memory for model');
      }
      
      // Copy model data to WASM heap
      this.module.HEAPU8.set(modelData, modelPtr);
      
      // Initialize Whisper context
      try {
        this.contextId = this.module.ccall(
          'whisper_init_from_buffer',
          'number',
          ['number', 'number'],
          [modelPtr, modelData.length]
        );
        
        if (this.contextId === 0) {
          throw new Error('whisper_init_from_buffer returned 0 (failed)');
        }
        
        this.modelLoaded = true;
        this.stats.modelLoaded = true;
        
        console.log('[WhisperWrapperFixed] Model loaded successfully, context ID:', this.contextId);
        
      } finally {
        // Free the model data from heap (context should now own it)
        this.module._free(modelPtr);
      }
      
    } catch (error) {
      console.error('[WhisperWrapperFixed] Failed to load model:', error);
      this.modelLoaded = false;
      this.stats.modelLoaded = false;
      throw error;
    }
  }
  
  /**
   * Check if the wrapper is ready for transcription
   */
  isReady() {
    return this.module && this.modelLoaded && this.contextId > 0;
  }
  
  /**
   * Transcribe audio data
   */
  async transcribe(audioData, options = {}) {
    if (!this.isReady()) {
      throw new Error('WhisperWrapperFixed not ready - call initialize() first');
    }
    
    if (this.isProcessing) {
      throw new Error('Already processing audio');
    }
    
    this.isProcessing = true;
    this.stats.isProcessing = true;
    const startTime = performance.now();
    
    try {
      console.log(`[WhisperWrapperFixed] Transcribing ${audioData.length} samples`);
      
      // Ensure audio is Float32Array
      const samples = audioData instanceof Float32Array ? audioData : new Float32Array(audioData);
      
      // Allocate memory for audio data
      const audioPtr = this.module._malloc(samples.length * 4);
      if (!audioPtr) {
        throw new Error('Failed to allocate memory for audio data');
      }
      
      // Copy audio data to WASM heap
      this.module.HEAPF32.set(samples, audioPtr / 4);
      
      try {
        // Get default parameters
        const params = this.module.ccall('whisper_full_default_params', 'number', ['number'], [0]);
        if (!params) {
          throw new Error('Failed to get default whisper parameters');
        }
        
        // Configure parameters - use setValue to set struct fields
        this.module.setValue(params + 4, this.config.threads, 'i32');     // n_threads
        this.module.setValue(params + 16, options.translate ? 1 : 0, 'i32'); // translate
        this.module.setValue(params + 20, 0, 'i32');  // no_context
        this.module.setValue(params + 24, 1, 'i32');  // single_segment
        this.module.setValue(params + 28, 0, 'i32');  // print_special
        this.module.setValue(params + 32, 0, 'i32');  // print_progress
        this.module.setValue(params + 36, 0, 'i32');  // print_realtime
        this.module.setValue(params + 40, 0, 'i32');  // print_timestamps
        
        // Run transcription
        console.log('[WhisperWrapperFixed] Calling whisper_full...');
        const result = this.module.ccall(
          'whisper_full',
          'number',
          ['number', 'number', 'number', 'number'],
          [this.contextId, params, audioPtr, samples.length]
        );
        
        if (result !== 0) {
          throw new Error(`whisper_full failed with code: ${result}`);
        }
        
        // Get number of segments
        const segmentCount = this.module.ccall(
          'whisper_full_n_segments',
          'number',
          ['number'],
          [this.contextId]
        );
        
        console.log(`[WhisperWrapperFixed] Found ${segmentCount} segments`);
        
        // Extract text from all segments
        let fullText = '';
        const segments = [];
        
        for (let i = 0; i < segmentCount; i++) {
          const textPtr = this.module.ccall(
            'whisper_full_get_segment_text',
            'number',
            ['number', 'number'],
            [this.contextId, i]
          );
          
          if (textPtr) {
            const segmentText = this.module.UTF8ToString(textPtr);
            fullText += segmentText;
            
            const startTime = this.module.ccall(
              'whisper_full_get_segment_t0',
              'number',
              ['number', 'number'],
              [this.contextId, i]
            );
            
            const endTime = this.module.ccall(
              'whisper_full_get_segment_t1',
              'number',
              ['number', 'number'],
              [this.contextId, i]
            );
            
            segments.push({
              text: segmentText.trim(),
              start: startTime / 100, // Convert to seconds
              end: endTime / 100
            });
          }
        }
        
        const processingTime = performance.now() - startTime;
        const audioDuration = samples.length / this.config.sampleRate;
        const realTimeFactor = audioDuration > 0 ? processingTime / (audioDuration * 1000) : 0;
        
        // Update stats
        this.stats.totalProcessingTime += processingTime;
        this.stats.processedSegments++;
        this.stats.averageRTF = (this.stats.averageRTF * (this.stats.processedSegments - 1) + realTimeFactor) / this.stats.processedSegments;
        this.stats.lastProcessingTime = processingTime;
        
        console.log(`[WhisperWrapperFixed] Transcription completed: "${fullText.trim()}" (${processingTime.toFixed(0)}ms, RTF: ${realTimeFactor.toFixed(2)}x)`);
        
        return {
          text: fullText.trim(),
          segments: segments,
          language: options.language || this.config.language,
          processingTime: processingTime,
          audioDuration: audioDuration,
          realTimeFactor: realTimeFactor
        };
        
      } finally {
        // Free audio memory
        this.module._free(audioPtr);
      }
      
    } catch (error) {
      console.error('[WhisperWrapperFixed] Transcription failed:', error);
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
      config: this.config,
      contextId: this.contextId
    };
  }
  
  /**
   * Clean up resources
   */
  destroy() {
    if (this.contextId > 0 && this.module) {
      try {
        this.module.ccall('whisper_free_context', 'void', ['number'], [this.contextId]);
        console.log('[WhisperWrapperFixed] Context freed');
      } catch (error) {
        console.error('[WhisperWrapperFixed] Error freeing context:', error);
      }
      this.contextId = 0;
    }
    
    this.modelLoaded = false;
    this.stats.modelLoaded = false;
    this.module = null;
  }
}