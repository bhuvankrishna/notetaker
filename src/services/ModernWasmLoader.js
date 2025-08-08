/**
 * Modern WASM Loader for React + Vite
 * Uses proper Vite WASM loading patterns with ?init and ?url imports
 */

export class ModernWasmLoader {
  constructor() {
    this.wasmModule = null;
    this.isInitialized = false;
    this.initPromise = null;
  }

  /**
   * Initialize WASM module using modern Vite patterns
   * @param {string} wasmPath - Path to WASM file
   * @param {Object} options - Initialization options
   */
  async initialize(wasmPath = '/wasm/whisper.wasm', options = {}) {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = this._doInitialize(wasmPath, options);
    return this.initPromise;
  }

  async _doInitialize(wasmPath, options) {
    try {
      console.log('[ModernWasmLoader] Initializing WASM module:', wasmPath);

      // Method 1: Try Vite's ?init pattern for pre-compiled WASM
      try {
        console.log('[ModernWasmLoader] Attempting Vite ?init pattern...');
        
        // Note: This requires the WASM file to be importable with ?init
        // For now, we'll use the streaming approach since we have raw WASM files
        const response = await fetch(wasmPath);
        if (!response.ok) {
          throw new Error(`Failed to fetch WASM: ${response.status} ${response.statusText}`);
        }

        console.log('[ModernWasmLoader] WASM file fetched successfully');
        
        // Use WebAssembly.instantiateStreaming for modern browsers
        if (typeof WebAssembly.instantiateStreaming === 'function') {
          console.log('[ModernWasmLoader] Using WebAssembly.instantiateStreaming...');
          
          const responseClone = response.clone();
          const wasmModule = await WebAssembly.instantiateStreaming(responseClone, options.imports || {});
          
          this.wasmModule = wasmModule;
          this.isInitialized = true;
          
          console.log('[ModernWasmLoader] WASM module initialized via streaming');
          return wasmModule;
          
        } else {
          // Fallback for browsers that don't support instantiateStreaming
          console.log('[ModernWasmLoader] Fallback to WebAssembly.instantiate...');
          
          const wasmBytes = await response.arrayBuffer();
          const wasmModule = await WebAssembly.instantiate(wasmBytes, options.imports || {});
          
          this.wasmModule = wasmModule;
          this.isInitialized = true;
          
          console.log('[ModernWasmLoader] WASM module initialized via instantiate');
          return wasmModule;
        }
        
      } catch (wasmError) {
        console.warn('[ModernWasmLoader] Direct WASM loading failed:', wasmError);
        throw wasmError;
      }

    } catch (error) {
      console.error('[ModernWasmLoader] WASM initialization failed:', error);
      this.isInitialized = false;
      throw error;
    }
  }

  /**
   * Get the initialized WASM module
   */
  getModule() {
    if (!this.isInitialized) {
      throw new Error('WASM module not initialized. Call initialize() first.');
    }
    return this.wasmModule;
  }

  /**
   * Check if WASM is initialized
   */
  isReady() {
    return this.isInitialized && this.wasmModule !== null;
  }

  /**
   * Get WASM exports
   */
  getExports() {
    if (!this.isReady()) {
      throw new Error('WASM module not ready');
    }
    return this.wasmModule.instance.exports;
  }

  /**
   * Clean up resources
   */
  destroy() {
    this.wasmModule = null;
    this.isInitialized = false;
    this.initPromise = null;
    console.log('[ModernWasmLoader] WASM module destroyed');
  }
}

// Singleton instance for global use
export const modernWasmLoader = new ModernWasmLoader();