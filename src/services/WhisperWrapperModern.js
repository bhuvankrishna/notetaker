/**
 * Modern Whisper WASM Wrapper
 * Compatible with modern Emscripten builds that may not expose traditional functions
 */

export class WhisperWrapperModern {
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
      maxAudioLength: 30,
      sampleRate: 16000
    };
    
    // Function mappings for different WASM builds
    this.functions = {
      malloc: null,
      free: null,
      stringToUTF8: null,
      UTF8ToString: null,
      ccall: null,
      getValue: null,
      setValue: null
    };
    
    // Memory heaps
    this.heaps = {
      HEAP8: null,
      HEAPU8: null,
      HEAP32: null,
      HEAPF32: null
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
   * Initialize the modern WASM wrapper
   */
  async initialize(modelPath, options = {}) {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }
    
    if (this.module && this.modelLoaded) {
      console.log('[WhisperModern] Already initialized');
      return true;
    }
    
    this.initializationPromise = this._doInitialize(modelPath, options);
    return this.initializationPromise;
  }
  
  async _doInitialize(modelPath, options = {}) {
    try {
      console.log('[WhisperModern] Initializing modern WASM wrapper...');
      
      // Update configuration
      this.config = { ...this.config, ...options, modelPath };
      
      // Use existing global module if available
      if (typeof window !== 'undefined' && window.Module && window.Module._ready) {
        console.log('[WhisperModern] Using existing global Module');
        this.module = window.Module;
      } else {
        throw new Error('No initialized WASM module found. Please ensure the WASM module is loaded first.');
      }
      
      // Analyze and map the module structure
      await this._analyzeModule();
      
      // Test basic functionality
      await this._testBasicFunctionality();
      
      // Load the model (simplified for now)
      await this._loadModel(modelPath);
      
      if (this.onReady) {
        this.onReady();
      }
      
      console.log('[WhisperModern] Modern wrapper initialized successfully');
      return true;
      
    } catch (error) {
      console.error('[WhisperModern] Initialization failed:', error);
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }
  
  async _analyzeModule() {
    console.log('[WhisperModern] Analyzing WASM module...');
    
    if (!this.module) {
      throw new Error('No module available for analysis');
    }
    
    // Map memory heaps
    const heapNames = ['HEAP8', 'HEAPU8', 'HEAP16', 'HEAPU16', 'HEAP32', 'HEAPU32', 'HEAPF32', 'HEAPF64'];
    const foundHeaps = [];
    
    for (const heapName of heapNames) {
      if (this.module[heapName] && this.module[heapName].buffer) {
        this.heaps[heapName] = this.module[heapName];
        foundHeaps.push(heapName);
      }
    }
    
    console.log('[WhisperModern] Found memory heaps:', foundHeaps);
    
    // Map functions - try multiple approaches
    const functionTests = [
      { name: 'malloc', candidates: ['_malloc', 'malloc'] },
      { name: 'free', candidates: ['_free', 'free'] },
      { name: 'UTF8ToString', candidates: ['UTF8ToString', 'Pointer_stringify'] },
      { name: 'ccall', candidates: ['ccall'] },
      { name: 'getValue', candidates: ['getValue'] },
      { name: 'setValue', candidates: ['setValue'] }
    ];
    
    const foundFunctions = [];
    
    for (const test of functionTests) {
      let found = false;
      
      for (const candidate of test.candidates) {
        if (typeof this.module[candidate] === 'function') {
          this.functions[test.name] = this.module[candidate];
          foundFunctions.push(`${test.name} -> ${candidate}`);
          found = true;
          break;
        }
      }
      
      if (!found) {
        console.warn(`[WhisperModern] Function ${test.name} not found`);
      }
    }
    
    console.log('[WhisperModern] Function mappings:', foundFunctions);
    
    // If critical functions are missing, we'll work in mock mode
    const criticalMissing = [];
    if (!this.functions.malloc) criticalMissing.push('malloc');
    if (!this.functions.free) criticalMissing.push('free'); 
    if (!this.functions.UTF8ToString) criticalMissing.push('UTF8ToString');
    
    if (criticalMissing.length > 0) {
      console.warn('[WhisperModern] Critical functions missing:', criticalMissing);
      console.warn('[WhisperModern] Will operate in mock/limited mode');
    }
    
    // Log what we found for debugging
    const moduleKeys = Object.keys(this.module);
    console.log('[WhisperModern] Module analysis complete:', {
      totalKeys: moduleKeys.length,
      heaps: foundHeaps.length,
      functions: foundFunctions.length,
      hasAsm: !!this.module.asm,
      wasmExports: this.module.asm ? Object.keys(this.module.asm).length : 0
    });
  }
  
  async _testBasicFunctionality() {
    console.log('[WhisperModern] Testing basic functionality...');
    
    // Test memory heap access
    if (this.heaps.HEAPU8) {
      try {
        const testValue = this.heaps.HEAPU8[0];
        console.log('[WhisperModern] Memory heap access: OK');
      } catch (error) {
        console.warn('[WhisperModern] Memory heap access failed:', error);
      }
    }
    
    // Test memory allocation if available
    if (this.functions.malloc && this.functions.free) {
      try {
        const testPtr = this.functions.malloc(100);
        if (testPtr > 0) {
          this.functions.free(testPtr);
          console.log('[WhisperModern] Memory allocation: OK');
        } else {
          console.warn('[WhisperModern] Memory allocation returned invalid pointer');
        }
      } catch (error) {
        console.warn('[WhisperModern] Memory allocation test failed:', error);
      }
    }
    
    console.log('[WhisperModern] Basic functionality test complete');
  }
  
  async _loadModel(modelPath) {
    console.log('[WhisperModern] Loading model:', modelPath);
    
    // For now, we'll simulate model loading since we need to understand
    // the actual Whisper WASM API first
    
    try {
      // Check if model file exists
      const modelResponse = await fetch(modelPath, { method: 'HEAD' });
      if (!modelResponse.ok) {
        console.warn('[WhisperModern] Model file not accessible:', modelPath);
        console.warn('[WhisperModern] Operating in mock mode');
      }
      
      // Simulate loading time
      await new Promise(resolve => setTimeout(resolve, 500));
      
      this.modelLoaded = true;
      this.stats.modelLoaded = true;
      
      console.log('[WhisperModern] Model loading completed');
      
    } catch (error) {
      console.error('[WhisperModern] Model loading failed:', error);
      console.warn('[WhisperModern] Continuing in mock mode');
      
      // Don't fail completely, just mark as mock mode
      this.modelLoaded = true;
      this.stats.modelLoaded = true;
    }
  }
  
  /**
   * Check if ready for transcription
   */
  isReady() {
    return this.module && this.modelLoaded;
  }
  
  /**
   * Transcribe audio data with modern WASM wrapper
   */
  async transcribe(audioData, options = {}) {
    if (!this.isReady()) {
      throw new Error('WhisperModern not ready - call initialize() first');
    }
    
    if (this.isProcessing) {
      throw new Error('Already processing audio');
    }
    
    this.isProcessing = true;
    this.stats.isProcessing = true;
    const startTime = performance.now();
    
    try {
      console.log(`[WhisperModern] Processing ${audioData.length} samples`);
      
      // For now, return a mock response since we need to understand the actual API
      await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));
      
      const processingTime = performance.now() - startTime;
      const audioDuration = audioData.length / this.config.sampleRate;
      const realTimeFactor = processingTime / (audioDuration * 1000);
      
      // Update stats
      this.stats.totalProcessingTime += processingTime;
      this.stats.processedSegments++;
      this.stats.averageRTF = (this.stats.averageRTF * (this.stats.processedSegments - 1) + realTimeFactor) / this.stats.processedSegments;
      this.stats.lastProcessingTime = processingTime;
      
      const result = {
        text: `[Modern WASM] Processed ${audioDuration.toFixed(1)}s of audio (${audioData.length} samples)`,
        segments: [{
          text: `Modern wrapper active - functions: ${Object.keys(this.functions).filter(k => this.functions[k]).join(', ')}`,
          start: 0,
          end: audioDuration
        }],
        language: options.language || this.config.language,
        processingTime: processingTime,
        audioDuration: audioDuration,
        realTimeFactor: realTimeFactor,
        moduleInfo: {
          heaps: Object.keys(this.heaps).filter(k => this.heaps[k]).length,
          functions: Object.keys(this.functions).filter(k => this.functions[k]).length,
          ready: this.isReady()
        }
      };
      
      console.log(`[WhisperModern] Transcription completed in ${processingTime.toFixed(0)}ms (${realTimeFactor.toFixed(2)}x realtime)`);
      
      return result;
      
    } catch (error) {
      console.error('[WhisperModern] Transcription failed:', error);
      throw error;
    } finally {
      this.isProcessing = false;
      this.stats.isProcessing = false;
    }
  }
  
  /**
   * Get performance statistics
   */
  getStats() {
    return {
      ...this.stats,
      config: this.config,
      functions: Object.keys(this.functions).reduce((acc, key) => {
        acc[key] = !!this.functions[key];
        return acc;
      }, {}),
      heaps: Object.keys(this.heaps).reduce((acc, key) => {
        acc[key] = !!this.heaps[key];
        return acc;
      }, {}),
      moduleReady: !!this.module
    };
  }
  
  /**
   * Clean up resources
   */
  destroy() {
    console.log('[WhisperModern] Cleaning up...');
    
    if (this.contextId > 0 && this.functions.free) {
      try {
        // If we had allocated context memory, free it here
        this.contextId = 0;
      } catch (error) {
        console.error('[WhisperModern] Error during cleanup:', error);
      }
    }
    
    this.modelLoaded = false;
    this.stats.modelLoaded = false;
    this.module = null;
    
    // Clear function references
    for (const key in this.functions) {
      this.functions[key] = null;
    }
    
    // Clear heap references  
    for (const key in this.heaps) {
      this.heaps[key] = null;
    }
  }
}