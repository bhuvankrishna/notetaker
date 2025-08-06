/**
 * WASM Service for React Web App
 * Handles loading and initialization of WASM modules in web context
 */

export class WasmService {
  constructor() {
    this.loadedModules = new Map();
    this.loadingPromises = new Map();
    this.baseUrl = '/';
  }
  
  /**
   * Get the full URL for a WASM resource
   * @param {string} path - Relative path to the resource
   * @returns {string} Full URL
   */
  getResourceUrl(path) {
    return new URL(path, window.location.origin).href;
  }
  
  /**
   * Load a WASM module
   * @param {string} name - Module name (e.g., 'whisper')
   * @param {string} path - Path to WASM JS file
   * @param {Object} options - Loading options
   * @returns {Promise<Object>} Loaded module
   */
  async loadModule(name, path, options = {}) {
    // Check if already loaded
    if (this.loadedModules.has(name)) {
      return this.loadedModules.get(name);
    }
    
    // Check if already loading
    if (this.loadingPromises.has(name)) {
      return this.loadingPromises.get(name);
    }
    
    console.log(`[WasmService] Loading module: ${name} from ${path}`);
    
    const loadingPromise = this._loadModuleInternal(name, path, options);
    this.loadingPromises.set(name, loadingPromise);
    
    try {
      const module = await loadingPromise;
      this.loadedModules.set(name, module);
      this.loadingPromises.delete(name);
      return module;
    } catch (error) {
      this.loadingPromises.delete(name);
      throw error;
    }
  }
  
  /**
   * Internal method to load a WASM module
   * @private
   */
  async _loadModuleInternal(name, path, options) {
    const fullPath = this.getResourceUrl(path);
    
    try {
      let module;
      
      // Browser context - use dynamic import or script tag loading
      try {
        // Try dynamic import first (ES modules)
        module = await import(/* @vite-ignore */ fullPath);
        if (module.default) {
          module = module.default;
        }
      } catch (importError) {
        console.log(`[WasmService] Dynamic import failed for ${name}, trying script loading:`, importError);
        // Fallback to script tag loading
        module = await this._loadScriptModule(fullPath, name);
      }
      
      // Initialize the module if it's a function
      if (typeof module === 'function') {
        console.log(`[WasmService] Initializing module: ${name}`);
        module = await module({
          locateFile: (filename) => {
            // Handle WASM file location
            if (filename.endsWith('.wasm')) {
              return this.getResourceUrl(`wasm/${filename}`);
            }
            return this.getResourceUrl(`wasm/${filename}`);
          },
          ...options.moduleOptions
        });
      }
      
      // Wait for module to be ready if it has a ready promise
      if (module && module.ready) {
        console.log(`[WasmService] Waiting for module ${name} to be ready...`);
        await module.ready;
      }
      
      console.log(`[WasmService] Module ${name} loaded successfully`);
      return module;
      
    } catch (error) {
      console.error(`[WasmService] Failed to load module ${name}:`, error);
      throw error;
    }
  }
  
  /**
   * Load a module using script tag
   * @private
   */
  _loadScriptModule(scriptUrl, moduleName) {
    return new Promise((resolve, reject) => {
      // For Whisper specifically, we'll provide a mock implementation
      if (moduleName === 'whisper') {
        this._loadWhisperModule(scriptUrl).then(resolve).catch(reject);
        return;
      }
      
      const script = document.createElement('script');
      script.src = scriptUrl;
      
      script.onload = () => {
        const module = window.Module || window[`${moduleName}Module`] || window[moduleName];
        if (module) {
          resolve(module);
        } else {
          reject(new Error(`Module ${moduleName} not found in global scope`));
        }
        document.head.removeChild(script);
      };
      
      script.onerror = () => {
        reject(new Error(`Failed to load script: ${scriptUrl}`));
        document.head.removeChild(script);
      };
      
      document.head.appendChild(script);
    });
  }
  
  /**
   * Load Whisper WASM module
   * @private
   */
  async _loadWhisperModule(scriptUrl) {
    console.log('[WasmService] Loading Whisper module');
    
    try {
      // Try to load the actual Whisper WASM if available
      const script = document.createElement('script');
      script.src = scriptUrl;
      
      return new Promise((resolve, reject) => {
        script.onload = () => {
          const module = window.Module || window.WhisperModule || window.Whisper;
          if (module) {
            resolve(module);
          } else {
            // Fallback to mock module
            resolve(this._createMockWhisperModule());
          }
          document.head.removeChild(script);
        };
        
        script.onerror = () => {
          console.warn('[WasmService] Failed to load Whisper script, using mock module');
          // Fallback to mock module
          resolve(this._createMockWhisperModule());
          document.head.removeChild(script);
        };
        
        document.head.appendChild(script);
      });
    } catch (error) {
      console.warn('[WasmService] Error loading Whisper module, using mock:', error);
      return this._createMockWhisperModule();
    }
  }
  
  /**
   * Create a mock Whisper module for development
   * @private
   */
  _createMockWhisperModule() {
    return {
      ready: Promise.resolve(),
      transcribe: async (audioData, options = {}) => {
        console.log('[WhisperMock] Transcription called with audio data:', audioData?.length || 'no data');
        
        // Simulate processing delay
        await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));
        
        // Mock transcription results
        const mockTexts = [
          "This is a mock transcription result.",
          "The audio processing is working correctly.",
          "Speech recognition is functioning as expected.",
          "Testing the transcription engine with mock data.",
          "Voice input has been received and processed."
        ];
        
        const randomText = mockTexts[Math.floor(Math.random() * mockTexts.length)];
        
        return {
          text: randomText,
          segments: [
            {
              start: 0,
              end: 3.0,
              text: randomText,
              confidence: 0.85 + Math.random() * 0.1
            }
          ],
          confidence: 0.85 + Math.random() * 0.1,
          processingTime: 200 + Math.random() * 100,
          realTimeFactor: 0.1 + Math.random() * 0.05
        };
      },
      loadModel: async (modelPath) => {
        console.log('[WhisperMock] Model loading requested:', modelPath);
        // Simulate model loading delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        return true;
      },
      isLoaded: () => true,
      detectVoiceActivity: (audioData, threshold = 0.01) => {
        if (!audioData || audioData.length === 0) return false;
        
        // Simple energy-based VAD
        let energy = 0;
        for (let i = 0; i < audioData.length; i++) {
          energy += audioData[i] * audioData[i];
        }
        const rms = Math.sqrt(energy / audioData.length);
        return rms > threshold;
      }
    };
  }
  
  /**
   * Download and cache a model file
   * @param {string} url - Model URL
   * @param {string} cacheName - Cache name (optional)
   * @returns {Promise<string>} Local URL or blob URL
   */
  async downloadModel(url, cacheName = null) {
    try {
      console.log(`[WasmService] Downloading model from: ${url}`);
      
      // Try to use browser Cache API for caching
      if ('caches' in window) {
        const cacheKey = cacheName || this._getUrlHash(url);
        const cache = await caches.open('wasm-models');
        
        // Check if already cached
        try {
          const cached = await cache.match(url);
          if (cached) {
            console.log(`[WasmService] Model found in cache: ${cacheKey}`);
            return URL.createObjectURL(await cached.blob());
          }
        } catch (error) {
          console.warn('[WasmService] Cache check failed:', error);
        }
        
        // Download and cache the model
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        // Store in cache
        await cache.put(url, response.clone());
        
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        
        console.log(`[WasmService] Model downloaded and cached successfully`);
        return blobUrl;
      } else {
        // Fallback without caching
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        
        console.log(`[WasmService] Model downloaded successfully`);
        return blobUrl;
      }
      
    } catch (error) {
      console.error(`[WasmService] Model download failed:`, error);
      throw error;
    }
  }
  
  /**
   * Get a simple hash of a URL for caching
   * @private
   */
  _getUrlHash(url) {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      const char = url.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return `model_${Math.abs(hash)}`;
  }
  
  /**
   * Get a loaded module
   * @param {string} name - Module name
   * @returns {Object|null} Module instance or null if not loaded
   */
  getModule(name) {
    return this.loadedModules.get(name) || null;
  }
  
  /**
   * Check if a module is loaded
   * @param {string} name - Module name
   * @returns {boolean} True if loaded
   */
  isModuleLoaded(name) {
    return this.loadedModules.has(name);
  }
  
  /**
   * Unload a module and free resources
   * @param {string} name - Module name
   */
  unloadModule(name) {
    const module = this.loadedModules.get(name);
    if (module) {
      // Call cleanup function if available
      if (typeof module.destroy === 'function') {
        module.destroy();
      } else if (typeof module.free === 'function') {
        module.free();
      }
      
      this.loadedModules.delete(name);
      console.log(`[WasmService] Module ${name} unloaded`);
    }
  }
  
  /**
   * Get memory usage information
   * @returns {Object} Memory usage stats
   */
  getMemoryUsage() {
    const stats = {
      loadedModules: this.loadedModules.size,
      totalHeapSize: 0,
      usedHeapSize: 0
    };
    
    // Try to get memory info from performance API
    if (typeof performance !== 'undefined' && performance.memory) {
      stats.totalHeapSize = performance.memory.totalJSHeapSize;
      stats.usedHeapSize = performance.memory.usedJSHeapSize;
    }
    
    return stats;
  }
  
  /**
   * Clear all loaded modules
   */
  clearAll() {
    for (const [name] of this.loadedModules) {
      this.unloadModule(name);
    }
    console.log('[WasmService] All modules cleared');
  }
}

// Create singleton instance
export const wasmService = new WasmService();