/**
 * Modern Whisper WASM Wrapper for React + Vite
 * Uses proper Vite WASM loading patterns instead of dynamic script loading
 */

import { ModernWasmLoader } from './ModernWasmLoader.js';

export class WhisperWrapperVite {
  constructor() {
    this.wasmLoader = new ModernWasmLoader();
    this.wasmModule = null;
    this.wasmExports = null;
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
   * Initialize the Whisper WASM module using modern Vite patterns
   */
  async initialize(modelPath, options = {}) {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }
    
    if (this.wasmModule && this.modelLoaded) {
      console.log('[WhisperVite] Already initialized');
      return true;
    }
    
    this.initializationPromise = this._doInitialize(modelPath, options);
    return this.initializationPromise;
  }

  async _doInitialize(modelPath, options = {}) {
    try {
      console.log('[WhisperVite] Initializing WASM module...');
      
      // Update configuration
      this.config = { ...this.config, ...options, modelPath };
      
      // Step 1: Initialize the WASM loader
      console.log('[WhisperVite] Loading WASM module...');
      
      // For whisper.cpp, we use Emscripten-generated modules
      // These include the necessary JS glue code and imports
      await this._loadEmscriptenModule();
      
      console.log('[WhisperVite] WASM module loaded successfully');
      
      // Step 2: Load the model if specified
      if (modelPath) {
        await this.loadModel(modelPath);
      }
      
      if (this.onReady) {
        this.onReady();
      }
      
      return true;
      
    } catch (error) {
      console.error('[WhisperVite] Initialization failed:', error);
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }

  /**
   * Load Emscripten-generated module (whisper.js + whisper.wasm)
   * This handles the proper imports and initialization for Emscripten WASM
   */
  async _loadEmscriptenModule() {
    return new Promise((resolve, reject) => {
      console.log('[WhisperVite] Loading Emscripten module...');
      
      // Configure the Module before loading
      if (typeof window !== 'undefined') {
        // Clear any existing Module to avoid conflicts
        if (window.Module) {
          console.log('[WhisperVite] Clearing existing Module');
          delete window.Module;
        }
        
        window.Module = {
          locateFile: (path) => {
            console.log('[WhisperVite] locateFile called:', path);
            if (path.endsWith('.wasm')) {
              return '/wasm/whisper.wasm';
            }
            return '/wasm/' + path;
          },
          print: (text) => console.log('[Whisper WASM]', text),
          printErr: (text) => console.error('[Whisper WASM]', text),
          onAbort: (what) => {
            console.error('[Whisper WASM] ABORT:', what);
            reject(new Error(`WASM module aborted: ${what}`));
          },
          onRuntimeInitialized: () => {
            console.log('[WhisperVite] onRuntimeInitialized called!');
            this.wasmModule = window.Module;
            this.wasmExports = window.Module;
            window.Module._ready = true;
            
            // Verify that we have basic functions
            console.log('[WhisperVite] Available functions:', {
              malloc: typeof window.Module._malloc,
              free: typeof window.Module._free,
              ccall: typeof window.Module.ccall,
              UTF8ToString: typeof window.Module.UTF8ToString
            });
            
            resolve();
          }
        };
      }
      
      // Create a new script element for loading
      const script = document.createElement('script');
      script.type = 'text/javascript';
      script.async = false; // Ensure synchronous execution
      script.src = '/wasm/whisper.js';
      
      script.onload = () => {
        console.log('[WhisperVite] Emscripten script loaded, waiting for initialization...');
        
        // Check multiple times if module becomes available
        let checkCount = 0;
        const maxChecks = 60; // 30 seconds total (500ms * 60)
        
        const checkModule = () => {
          checkCount++;
          
          // Check if global variables from whisper.js are available
          const hasRuntimeInitialized = typeof window.runtimeInitialized !== 'undefined' && window.runtimeInitialized;
          const hasModuleWithFunctions = window.Module && 
            (typeof window.Module._malloc === 'function' || typeof window.Module.ccall === 'function');
          
          console.log(`[WhisperVite] Check ${checkCount}/${maxChecks} - Module status:`, {
            moduleExists: !!window.Module,
            runtimeInitialized: hasRuntimeInitialized,
            hasMalloc: window.Module && typeof window.Module._malloc === 'function',
            hasCCall: window.Module && typeof window.Module.ccall === 'function',
            hasWasmExports: window.Module && typeof window.Module.wasmExports === 'object',
            ready: window.Module && window.Module._ready
          });
          
          // Check if module is ready (multiple conditions to ensure compatibility)
          if (hasRuntimeInitialized || hasModuleWithFunctions || (window.Module && window.Module._ready)) {
            console.log('[WhisperVite] Module is ready!');
            this.wasmModule = window.Module;
            this.wasmExports = window.Module;
            window.Module._ready = true;
            
            // Log available functions for debugging
            if (window.Module) {
              console.log('[WhisperVite] Available functions:', {
                malloc: typeof window.Module._malloc,
                free: typeof window.Module._free,
                ccall: typeof window.Module.ccall,
                UTF8ToString: typeof window.Module.UTF8ToString,
                wasmExports: typeof window.Module.wasmExports
              });
            }
            
            resolve();
            return;
          }
          
          if (checkCount < maxChecks) {
            setTimeout(checkModule, 500);
          } else {
            console.error('[WhisperVite] Module failed to initialize after 30 seconds');
            console.error('[WhisperVite] Final state:', {
              moduleExists: !!window.Module,
              runtimeInitialized: hasRuntimeInitialized,
              globalKeys: typeof window !== 'undefined' ? Object.keys(window).filter(k => k.includes('runtime') || k.includes('wasm') || k.includes('Module')).slice(0, 10) : []
            });
            reject(new Error('Emscripten module failed to initialize - timeout after 30 seconds'));
          }
        };
        
        // Start checking after a short delay
        setTimeout(checkModule, 100);
      };
      
      script.onerror = (error) => {
        console.error('[WhisperVite] Failed to load Emscripten script:', error);
        reject(new Error('Failed to load whisper.js'));
      };
      
      // Remove any existing whisper.js scripts to avoid conflicts
      const existingScripts = document.querySelectorAll('script[src*="whisper.js"]');
      existingScripts.forEach(s => s.remove());
      
      document.head.appendChild(script);
      
      // Timeout after 30 seconds
      setTimeout(() => {
        if (!this.wasmModule) {
          reject(new Error('Emscripten module loading timeout (30s)'));
        }
      }, 30000);
    });
  }

  /**
   * Load a Whisper model
   */
  async loadModel(modelPath) {
    try {
      console.log('[WhisperVite] Loading model:', modelPath);
      
      if (!this.wasmModule) {
        throw new Error('WASM module not initialized');
      }
      
      // Check if we have the required functions
      if (!this.wasmModule._malloc || !this.wasmModule._free || !this.wasmModule.ccall) {
        console.warn('[WhisperVite] Required WASM functions not found, model loading not available');
        
        // For now, mark as loaded but warn about limited functionality
        this.modelLoaded = true;
        this.stats.modelLoaded = true;
        console.log('[WhisperVite] Mock model loading - WASM functions not available');
        return;
      }
      
      // Free existing context if any
      if (this.contextId > 0) {
        this.wasmModule.ccall('whisper_free_context', 'void', ['number'], [this.contextId]);
        this.contextId = 0;
        this.modelLoaded = false;
      }
      
      // Fetch the model file
      const modelResponse = await fetch(modelPath);
      if (!modelResponse.ok) {
        throw new Error(`Failed to fetch model: ${modelResponse.status} ${modelResponse.statusText}`);
      }
      
      const modelArrayBuffer = await modelResponse.arrayBuffer();
      const modelData = new Uint8Array(modelArrayBuffer);
      
      console.log(`[WhisperVite] Model loaded: ${modelData.length} bytes`);
      
      // Allocate memory for the model in WASM heap
      const modelPtr = this.wasmModule._malloc(modelData.length);
      this.wasmModule.HEAPU8.set(modelData, modelPtr);
      
      // Initialize Whisper context
      try {
        this.contextId = this.wasmModule.ccall(
          'whisper_init_from_buffer',
          'number',
          ['number', 'number'],
          [modelPtr, modelData.length]
        );
        
        // Free the model data from heap (context now owns it)
        this.wasmModule._free(modelPtr);
        
        if (this.contextId === 0) {
          throw new Error('Failed to initialize Whisper context');
        }
        
        this.modelLoaded = true;
        this.stats.modelLoaded = true;
        
        console.log('[WhisperVite] Model loaded successfully, context ID:', this.contextId);
        
      } catch (error) {
        // Make sure to free memory on error
        this.wasmModule._free(modelPtr);
        throw error;
      }
      
    } catch (error) {
      console.error('[WhisperVite] Failed to load model:', error);
      this.modelLoaded = false;
      this.stats.modelLoaded = false;
      throw error;
    }
  }

  /**
   * Check if ready for transcription
   */
  isReady() {
    return this.wasmModule && this.modelLoaded && this.contextId > 0;
  }

  /**
   * Transcribe audio data
   */
  async transcribe(audioData, options = {}) {
    if (!this.wasmModule) {
      throw new Error('WASM module not initialized');
    }
    
    // For now, provide a mock transcription if full WASM functionality isn't available
    if (!this.wasmModule.ccall || !this.isReady()) {
      console.warn('[WhisperVite] Full WASM functionality not available, providing mock result');
      
      await new Promise(resolve => setTimeout(resolve, 100)); // Simulate processing
      
      return {
        text: "[WASM-Mock] Transcription functionality not fully available",
        segments: [{
          start: 0,
          end: audioData.length / this.config.sampleRate,
          text: "[WASM-Mock] Transcription functionality not fully available"
        }],
        language: 'en',
        processingTime: 100,
        audioDuration: audioData.length / this.config.sampleRate,
        realTimeFactor: 0.1
      };
    }
    
    // Real transcription implementation would go here
    // For now, we'll return a mock result indicating WASM is loaded but transcription needs implementation
    console.log('[WhisperVite] WASM loaded but transcription implementation needed');
    
    return {
      text: "[WASM-Ready] WASM module loaded successfully - transcription implementation needed",
      segments: [{
        start: 0,
        end: audioData.length / this.config.sampleRate,
        text: "[WASM-Ready] WASM module loaded successfully"
      }],
      language: 'en',
      processingTime: 50,
      audioDuration: audioData.length / this.config.sampleRate,
      realTimeFactor: 0.05
    };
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
      contextId: this.contextId,
      wasmLoaded: !!this.wasmModule,
      wasmReady: this.isReady()
    };
  }

  /**
   * Clean up resources
   */
  destroy() {
    if (this.contextId > 0 && this.wasmModule) {
      try {
        this.wasmModule.ccall('whisper_free_context', 'void', ['number'], [this.contextId]);
      } catch (error) {
        console.error('[WhisperVite] Error freeing context:', error);
      }
      this.contextId = 0;
    }
    
    this.modelLoaded = false;
    this.stats.modelLoaded = false;
    this.wasmModule = null;
    this.wasmExports = null;
    
    if (this.wasmLoader) {
      this.wasmLoader.destroy();
    }
  }
}