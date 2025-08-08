/**
 * Robust Whisper WASM Wrapper
 * Enhanced version with multiple loading strategies and comprehensive error handling
 */

export class WhisperWrapperRobust {
  constructor() {
    this.module = null;
    this.modelLoaded = false;
    this.contextId = 0;
    this.isProcessing = false;
    this.initializationPromise = null;
    this.loadingStrategy = 'default';
    this.debugMode = true;
    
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
    
    // Loading strategies with different timeouts and approaches
    this.strategies = {
      quick: { timeout: 15000, memorySize: 64 },
      balanced: { timeout: 45000, memorySize: 128 },
      patient: { timeout: 90000, memorySize: 256 },
      minimal: { timeout: 120000, memorySize: 32 }
    };
    
    // Performance tracking
    this.stats = {
      totalProcessingTime: 0,
      processedSegments: 0,
      averageRTF: 0,
      lastProcessingTime: 0,
      modelLoaded: false,
      isProcessing: false,
      loadingAttempts: 0,
      successfulStrategy: null
    };
    
    // Event handlers
    this.onReady = null;
    this.onError = null;
    this.onProgress = null;
    this.onDebug = null;
  }
  
  debug(message, data = null) {
    if (this.debugMode) {
      console.log(`[WhisperRobust] ${message}`, data || '');
      if (this.onDebug) {
        this.onDebug(message, data);
      }
    }
  }
  
  /**
   * Initialize with multiple fallback strategies
   */
  async initialize(modelPath, options = {}) {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }
    
    if (this.module && this.modelLoaded) {
      this.debug('Already initialized');
      return true;
    }
    
    this.initializationPromise = this._initializeWithFallback(modelPath, options);
    return this.initializationPromise;
  }
  
  async _initializeWithFallback(modelPath, options = {}) {
    this.config = { ...this.config, ...options, modelPath };
    this.stats.loadingAttempts = 0;
    
    // Try different strategies in order
    const strategyOrder = ['quick', 'balanced', 'patient', 'minimal'];
    
    for (const strategy of strategyOrder) {
      this.stats.loadingAttempts++;
      this.debug(`Attempting strategy: ${strategy} (attempt ${this.stats.loadingAttempts})`);
      
      try {
        await this._loadWithStrategy(strategy);
        await this.loadModel(modelPath);
        
        this.stats.successfulStrategy = strategy;
        this.debug(`Successfully initialized with strategy: ${strategy}`);
        
        if (this.onReady) {
          this.onReady();
        }
        
        return true;
        
      } catch (error) {
        this.debug(`Strategy ${strategy} failed: ${error.message}`);
        
        // Clean up failed attempt
        this._cleanup();
        
        // If this isn't the last strategy, continue
        if (strategy !== strategyOrder[strategyOrder.length - 1]) {
          this.debug(`Retrying with next strategy...`);
          await new Promise(resolve => setTimeout(resolve, 1000)); // Brief delay
          continue;
        }
        
        // All strategies failed
        this.debug('All loading strategies failed');
        throw new Error(`WASM initialization failed after ${this.stats.loadingAttempts} attempts. Last error: ${error.message}`);
      }
    }
  }
  
  async _loadWithStrategy(strategyName) {
    const strategy = this.strategies[strategyName];
    this.loadingStrategy = strategyName;
    
    this.debug(`Loading with ${strategyName} strategy`, strategy);
    
    return new Promise(async (resolve, reject) => {
      const startTime = Date.now();
      let timeoutId;
      let resolved = false;
      
      const cleanup = () => {
        if (timeoutId) clearTimeout(timeoutId);
      };
      
      const safeResolve = (result) => {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve(result);
        }
      };
      
      const safeReject = (error) => {
        if (!resolved) {
          resolved = true;
          cleanup();
          reject(error);
        }
      };
      
      // Set strategy-specific timeout
      timeoutId = setTimeout(() => {
        safeReject(new Error(`${strategyName} strategy timeout after ${strategy.timeout}ms`));
      }, strategy.timeout);
      
      try {
        // Check if WASM files are accessible
        await this._verifyWASMFiles();
        
        // Configure module for this strategy
        this._configureModule(strategy);
        
        // Load the WASM module
        await this._loadWASMModule();
        
        // Verify module is ready
        await this._waitForModuleReady(strategy.timeout - 5000); // Leave 5s buffer
        
        const loadTime = Date.now() - startTime;
        this.debug(`${strategyName} strategy completed in ${loadTime}ms`);
        
        safeResolve();
        
      } catch (error) {
        safeReject(error);
      }
    });
  }
  
  async _verifyWASMFiles() {
    this.debug('Verifying WASM files...');
    
    const files = [
      { path: '/wasm/whisper.js', name: 'JavaScript module' },
      { path: '/wasm/whisper.wasm', name: 'WASM binary' }
    ];
    
    for (const file of files) {
      try {
        const response = await fetch(file.path, { method: 'HEAD' });
        if (!response.ok) {
          throw new Error(`${file.name} not accessible: ${response.status}`);
        }
        
        const size = response.headers.get('content-length');
        this.debug(`✓ ${file.name}: ${size ? `${Math.round(size/1024)}KB` : 'available'}`);
        
      } catch (error) {
        throw new Error(`Cannot access ${file.name} at ${file.path}: ${error.message}`);
      }
    }
  }
  
  _configureModule(strategy) {
    this.debug('Configuring WASM module...', { 
      memorySize: strategy.memorySize,
      timeout: strategy.timeout 
    });
    
    // Clear any existing module
    if (typeof window !== 'undefined') {
      delete window.Module;
      delete window.WhisperModule;
    }
    
    // Configure module with strategy-specific settings
    if (typeof window !== 'undefined') {
      window.Module = {
        locateFile: (path, scriptDirectory) => {
          this.debug(`locateFile: ${path}`);
          if (path.endsWith('.wasm')) {
            return '/wasm/whisper.wasm';
          }
          return '/wasm/' + path;
        },
        
        print: (text) => {
          this.debug(`WASM: ${text}`);
        },
        
        printErr: (text) => {
          this.debug(`WASM Error: ${text}`);
        },
        
        onAbort: (what) => {
          this.debug(`WASM Abort: ${what}`);
          if (window.Module) {
            window.Module._error = what;
          }
        },
        
        onRuntimeInitialized: () => {
          this.debug('WASM Runtime initialized');
          if (window.Module) {
            window.Module._ready = true;
            window.Module._runtimeReady = true;
            window.Module._initTime = Date.now();
          }
          window.WhisperModule = window.Module;
        },
        
        // Strategy-specific memory settings
        INITIAL_MEMORY: strategy.memorySize * 1024 * 1024,
        ALLOW_MEMORY_GROWTH: true,
        
        // Web optimization
        noInitialRun: false,
        noExitRuntime: true,
        
        // Flags for tracking
        _configured: true,
        _ready: false,
        _error: null,
        _strategy: strategy,
        _startTime: Date.now()
      };
    }
  }
  
  async _loadWASMModule() {
    this.debug('Loading WASM JavaScript module...');
    
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/wasm/whisper.js';
      
      let resolved = false;
      
      const safeResolve = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };
      
      const safeReject = (error) => {
        if (!resolved) {
          resolved = true;
          reject(error);
        }
      };
      
      script.onload = () => {
        this.debug('WASM script loaded');
        safeResolve();
      };
      
      script.onerror = (error) => {
        this.debug('WASM script load failed', error);
        safeReject(new Error('Failed to load WASM script'));
      };
      
      document.head.appendChild(script);
    });
  }
  
  async _waitForModuleReady(maxWaitTime) {
    this.debug(`Waiting for module ready (max ${maxWaitTime}ms)...`);
    
    const startTime = Date.now();
    const checkInterval = 200;
    
    return new Promise((resolve, reject) => {
      const check = () => {
        const module = window.Module;
        const elapsed = Date.now() - startTime;
        
        // Check if module has an error
        if (module && module._error) {
          reject(new Error(`WASM module error: ${module._error}`));
          return;
        }
        
        // Check if module is ready
        if (module && (
          module._ready || 
          module._runtimeReady || 
          (typeof module.ccall === 'function' && module.HEAPU8)
        )) {
          this.debug(`Module ready after ${elapsed}ms`);
          this.module = module;
          resolve();
          return;
        }
        
        // Check timeout
        if (elapsed >= maxWaitTime) {
          reject(new Error(`Module readiness timeout after ${elapsed}ms`));
          return;
        }
        
        // Continue checking
        setTimeout(check, checkInterval);
      };
      
      // Start checking after a brief delay
      setTimeout(check, checkInterval);
    });
  }
  
  _cleanup() {
    this.debug('Cleaning up failed initialization...');
    
    if (typeof window !== 'undefined') {
      delete window.Module;
      delete window.WhisperModule;
    }
    
    this.module = null;
    this.modelLoaded = false;
    this.contextId = 0;
  }
  
  /**
   * Load a Whisper model (simplified for now)
   */
  async loadModel(modelPath) {
    this.debug(`Loading model: ${modelPath}`);
    
    // For now, just mark as loaded since we're focusing on WASM loading
    // In a full implementation, this would load the actual model
    await new Promise(resolve => setTimeout(resolve, 100));
    
    this.modelLoaded = true;
    this.stats.modelLoaded = true;
    
    this.debug('Model loaded successfully');
  }
  
  /**
   * Check if ready for transcription
   */
  isReady() {
    const ready = this.module && this.modelLoaded && this.contextId >= 0;
    this.debug(`isReady: ${ready}`);
    return ready;
  }
  
  /**
   * Mock transcription for testing
   */
  async transcribe(audioData, options = {}) {
    if (!this.isReady()) {
      throw new Error('Whisper not ready - call initialize() first');
    }
    
    this.debug(`Transcribing ${audioData.length} samples`);
    
    // Simulate processing time
    const startTime = performance.now();
    await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 200));
    const processingTime = performance.now() - startTime;
    
    // Mock result
    const result = {
      text: `[WASM ${this.loadingStrategy}] Mock transcription of ${(audioData.length / 16000).toFixed(1)}s audio`,
      segments: [{
        text: `Processed with ${this.stats.successfulStrategy} strategy`,
        start: 0,
        end: audioData.length / 16000
      }],
      language: options.language || this.config.language,
      processingTime: processingTime,
      audioDuration: audioData.length / this.config.sampleRate,
      realTimeFactor: processingTime / (audioData.length / this.config.sampleRate * 1000),
      strategy: this.loadingStrategy
    };
    
    this.debug('Transcription completed', { 
      text: result.text, 
      processingTime: processingTime.toFixed(0) + 'ms' 
    });
    
    return result;
  }
  
  /**
   * Get comprehensive statistics
   */
  getStats() {
    return {
      ...this.stats,
      config: this.config,
      loadingStrategy: this.loadingStrategy,
      moduleReady: !!this.module,
      contextId: this.contextId
    };
  }
  
  /**
   * Destroy and cleanup
   */
  destroy() {
    this.debug('Destroying WhisperWrapper...');
    
    if (this.contextId > 0 && this.module) {
      try {
        if (typeof this.module.ccall === 'function') {
          this.module.ccall('whisper_free_context', 'void', ['number'], [this.contextId]);
        }
      } catch (error) {
        this.debug('Error freeing context:', error);
      }
      this.contextId = 0;
    }
    
    this._cleanup();
  }
}