/**
 * Transcription Engine
 * Handles speech-to-text conversion using offline Whisper.cpp WASM models
 * Week 3 implementation with real WASM integration
 */

import { wasmService } from './wasmService.js';
import { WhisperWrapper } from './WhisperWrapper.js';

export class TranscriptionEngine {
  constructor() {
    this.isInitialized = false;
    this.isRunning = false;
    this.whisperWrapper = null;
    this.wasmService = null;
    
    // Streaming components - simplified for web app
    this.streamingProcessor = null;
    this.resultStreamingManager = null;
    this.predictiveProcessor = null;
    this.latencyOptimizer = null;
    
    this.config = {
      modelSize: 'tiny.en',
      language: 'en',
      vadEnabled: true,
      confidenceThreshold: 0.7,
      processingMode: 'balanced',
      sampleRate: 16000,
      maxAudioLength: 30,
      threads: Math.min(4, navigator.hardwareConcurrency || 4)
    };
    
    // Legacy queues - replaced by streaming processor
    this.audioQueue = [];
    this.processingQueue = [];
    this.isProcessing = false;
    
    // Enhanced streaming configuration
    this.streamingConfig = {
      enableStreaming: false, // Simplified for initial web app version
      chunkSizeMs: 250,
      overlapMs: 50,
      priorityProcessing: true,
      resultStreaming: false,
      latencyOptimization: false
    };
    
    // Callbacks
    this.onTranscription = null;
    this.onError = null;
    this.onProgress = null;
    
    // Performance tracking
    this.stats = {
      totalProcessingTime: 0,
      processedSegments: 0,
      averageRTF: 0,
      modelLoadTime: 0
    };
    
    // WASM mode (real implementation) - enable for production use
    // Toggle this to true for real WASM transcription, false for testing
    this.mockMode = false; // Real WASM mode enabled
    
    // Mock transcription data for testing
    this.mockTranscriptions = [
      "Hello, this is a test transcription.",
      "Voice recognition is working correctly.",
      "The audio quality is good.",
      "Transcription engine is operational.",
      "Testing offline speech recognition."
    ];
    this.mockIndex = 0;
  }

  async initialize() {
    try {
      console.log('[TranscriptionEngine] Initializing WASM-based transcription engine...');
      
      const startTime = performance.now();
      
      if (this.mockMode) {
        // Mock initialization for testing
        await this.initializeMockMode();
      } else {
        // Real WASM initialization
        await this.initializeWasmMode();
      }
      
      this.stats.modelLoadTime = (performance.now() - startTime) / 1000;
      this.isInitialized = true;
      
      console.log(`[TranscriptionEngine] Initialized successfully in ${this.stats.modelLoadTime.toFixed(2)}s`);
      
    } catch (error) {
      console.error('[TranscriptionEngine] Initialization failed:', error);
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }

  async initializeMockMode() {
    // Simulate model loading delay
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    console.log('[TranscriptionEngine] Mock mode initialized');
  }

  async initializeWasmMode() {
    console.log('[TranscriptionEngine] Initializing WASM mode...');
    
    try {
      // Initialize WASM service and Whisper wrapper using imported classes
      try {
        this.wasmService = wasmService;
        this.whisperWrapper = new WhisperWrapper();
      } catch (error) {
        console.warn('[TranscriptionEngine] Failed to initialize WASM classes:', error);
        console.warn('[TranscriptionEngine] Falling back to mock mode');
        this.mockMode = true;
        await this.initializeMockMode();
        return;
      }
      
      // Set up event handlers if wrapper is available
      if (this.whisperWrapper) {
        this.whisperWrapper.onError = (error) => {
          console.error('[TranscriptionEngine] Whisper error:', error);
          if (this.onError) {
            this.onError(error);
          }
        };
        
        this.whisperWrapper.onProgress = (progress) => {
          if (this.onProgress) {
            this.onProgress(progress);
          }
        };
        
        // Load the Whisper WASM module
        console.log('[TranscriptionEngine] Loading Whisper WASM module...');
        
        if (this.wasmService) {
          const wasmModule = await this.wasmService.loadModule('whisper', '/wasm/whisper.js', {
            moduleOptions: {
              print: (text) => console.log('[Whisper]', text),
              printErr: (text) => console.error('[Whisper]', text),
            }
          });
        } else {
          console.warn('[TranscriptionEngine] WasmService not available, attempting direct load...');
        }
      } else {
        console.warn('[TranscriptionEngine] WhisperWrapper not available, falling back to mock mode');
        this.mockMode = true;
        await this.initializeMockMode();
        return;
      }
      
      // Get the model path - updated for web app
      const modelPath = `/models/ggml-${this.config.modelSize}.bin`;
      
      // Check if model exists
      try {
        const response = await fetch(modelPath, { method: 'HEAD' });
        if (!response.ok) {
          throw new Error(`Model not found: ${modelPath}`);
        }
        console.log('[TranscriptionEngine] Model found at:', modelPath);
      } catch (error) {
        console.warn('[TranscriptionEngine] Model not found locally, this is expected for first run');
        console.warn('[TranscriptionEngine] Please ensure models are available in public/models/');
        
        // Fallback to mock mode if model not found
        console.warn('[TranscriptionEngine] Falling back to mock mode due to missing model');
        this.mockMode = true;
        await this.initializeMockMode();
        return;
      }
      
      // Initialize Whisper with the model
      console.log('[TranscriptionEngine] Initializing Whisper with model:', modelPath);
      await this.whisperWrapper.initialize(modelPath, {
        language: this.config.language,
        threads: this.config.threads,
        maxAudioLength: this.config.maxAudioLength,
        sampleRate: this.config.sampleRate
      });
      
      console.log('[TranscriptionEngine] WASM mode initialized successfully');
      
    } catch (error) {
      console.error('[TranscriptionEngine] WASM initialization failed:', error);
      throw error;
    }
  }

  async start() {
    try {
      if (!this.isInitialized) {
        throw new Error('Transcription engine not initialized');
      }
      
      if (this.isRunning) {
        console.log('[TranscriptionEngine] Already running');
        return;
      }
      
      console.log('[TranscriptionEngine] Starting transcription...');
      
      this.isRunning = true;
      
      // Start legacy processing loop for backwards compatibility
      this.startProcessingLoop();
      
      console.log('[TranscriptionEngine] Transcription started');
      
    } catch (error) {
      console.error('[TranscriptionEngine] Failed to start:', error);
      throw error;
    }
  }

  async stop() {
    try {
      console.log('[TranscriptionEngine] Stopping transcription...');
      
      this.isRunning = false;
      
      // Clear legacy queues
      this.audioQueue = [];
      this.processingQueue = [];
      
      console.log('[TranscriptionEngine] Transcription stopped');
      
    } catch (error) {
      console.error('[TranscriptionEngine] Error stopping:', error);
      throw error;
    }
  }

  processAudio(audioData) {
    if (!this.isRunning) {
      return;
    }
    
    try {
      // Legacy processing for initial web app version
      this.audioQueue.push({
        data: audioData.data,
        sampleRate: audioData.sampleRate,
        timestamp: audioData.timestamp,
        level: audioData.level
      });
      
      // Limit queue size
      if (this.audioQueue.length > 100) {
        this.audioQueue.shift(); // Remove oldest
      }
      
    } catch (error) {
      console.error('[TranscriptionEngine] Error processing audio:', error);
      if (this.onError) {
        this.onError(error);
      }
    }
  }

  startProcessingLoop() {
    const processChunk = async () => {
      if (!this.isRunning) {
        return;
      }
      
      try {
        await this.processAudioQueue();
      } catch (error) {
        console.error('[TranscriptionEngine] Processing error:', error);
        if (this.onError) {
          this.onError(error);
        }
      }
      
      // Schedule next processing
      if (this.isRunning) {
        setTimeout(processChunk, this.getProcessingInterval());
      }
    };
    
    // Start the processing loop
    setTimeout(processChunk, 100);
  }

  async processAudioQueue() {
    if (this.isProcessing || this.audioQueue.length === 0) {
      return;
    }
    
    this.isProcessing = true;
    
    try {
      // Get audio chunks to process
      const chunks = this.audioQueue.splice(0, Math.min(10, this.audioQueue.length));
      
      if (chunks.length === 0) {
        return;
      }
      
      // Combine chunks
      const combinedAudio = this.combineAudioChunks(chunks);
      
      // Check if we have enough audio to process
      if (combinedAudio.data.length < this.getMinimumAudioLength()) {
        // Add back to queue if not enough data
        this.audioQueue.unshift(...chunks);
        return;
      }
      
      // Perform transcription
      const result = await this.transcribeAudio(combinedAudio);
      
      if (result && result.text && result.confidence >= this.config.confidenceThreshold) {
        // Call transcription callback
        if (this.onTranscription) {
          this.onTranscription(result.text, result.confidence);
        }
      }
      
    } finally {
      this.isProcessing = false;
    }
  }

  combineAudioChunks(chunks) {
    // Calculate total length
    let totalLength = 0;
    for (const chunk of chunks) {
      totalLength += chunk.data.length;
    }
    
    // Combine all chunks
    const combinedData = new Float32Array(totalLength);
    let offset = 0;
    
    for (const chunk of chunks) {
      combinedData.set(chunk.data, offset);
      offset += chunk.data.length;
    }
    
    return {
      data: combinedData,
      sampleRate: chunks[0].sampleRate,
      timestamp: chunks[0].timestamp,
      level: chunks.reduce((avg, chunk) => avg + chunk.level, 0) / chunks.length
    };
  }

  async transcribeAudio(audioData) {
    if (this.mockMode) {
      return await this.mockTranscribe(audioData);
    } else {
      return await this.wasmTranscribe(audioData);
    }
  }

  async mockTranscribe(audioData) {
    // Simulate processing delay
    await new Promise(resolve => setTimeout(resolve, 200 + Math.random() * 300));
    
    // Only transcribe if there's sufficient audio level (simulate VAD)
    if (audioData.level < 0.01) {
      return null;
    }
    
    // Return mock transcription
    const text = this.mockTranscriptions[this.mockIndex];
    this.mockIndex = (this.mockIndex + 1) % this.mockTranscriptions.length;
    
    return {
      text: text,
      confidence: 0.8 + Math.random() * 0.2, // Random confidence between 0.8-1.0
      timestamp: Date.now()
    };
  }

  async wasmTranscribe(audioData) {
    try {
      if (!this.whisperWrapper || !this.whisperWrapper.isReady()) {
        console.warn('[TranscriptionEngine] Whisper not ready, skipping transcription');
        return null;
      }
      
      // Voice Activity Detection (if enabled)
      if (this.config.vadEnabled) {
        const hasVoice = this.whisperWrapper.detectVoiceActivity(audioData.data, 0.01);
        if (!hasVoice) {
          return null; // No voice detected
        }
      }
      
      console.log(`[TranscriptionEngine] Transcribing ${audioData.data.length} samples`);
      
      // Run transcription
      const result = await this.whisperWrapper.transcribe(audioData.data, {
        language: this.config.language
      });
      
      if (!result || !result.text) {
        return null;
      }
      
      // Update statistics
      this.stats.totalProcessingTime += result.processingTime || 0;
      this.stats.processedSegments++;
      if (result.realTimeFactor) {
        this.stats.averageRTF = (this.stats.averageRTF * (this.stats.processedSegments - 1) + result.realTimeFactor) / this.stats.processedSegments;
      }
      
      console.log(`[TranscriptionEngine] Transcription result: "${result.text}" (RTF: ${result.realTimeFactor?.toFixed(2)}x)`);
      
      return {
        text: result.text.trim(),
        confidence: 0.9, // Whisper doesn't provide confidence, use high default
        timestamp: Date.now(),
        processingTime: result.processingTime,
        realTimeFactor: result.realTimeFactor,
        segments: result.segments || []
      };
      
    } catch (error) {
      console.error('[TranscriptionEngine] WASM transcription failed:', error);
      if (this.onError) {
        this.onError(error);
      }
      return null;
    }
  }

  getProcessingInterval() {
    switch (this.config.processingMode) {
      case 'fast':
        return 100; // 100ms
      case 'balanced':
        return 250; // 250ms
      case 'accurate':
        return 500; // 500ms
      default:
        return 250;
    }
  }

  getMinimumAudioLength() {
    // Minimum audio length for transcription (in samples)
    // At 16kHz, this is about 1 second of audio
    return this.config.sampleRate || 16000;
  }

  async updateConfig(newConfig) {
    try {
      console.log('[TranscriptionEngine] Updating configuration:', newConfig);
      
      const wasRunning = this.isRunning;
      
      // Stop if running
      if (wasRunning) {
        await this.stop();
      }
      
      // Update configuration
      this.config = { ...this.config, ...newConfig };
      
      // Update streaming configuration if provided
      if (newConfig.streamingConfig) {
        this.streamingConfig = { ...this.streamingConfig, ...newConfig.streamingConfig };
      }
      
      // Restart if it was running
      if (wasRunning) {
        await this.start();
      }
      
      console.log('[TranscriptionEngine] Configuration updated successfully');
      
    } catch (error) {
      console.error('[TranscriptionEngine] Failed to update configuration:', error);
      throw error;
    }
  }

  getStatus() {
    const baseStatus = {
      isInitialized: this.isInitialized,
      isRunning: this.isRunning,
      isProcessing: this.isProcessing,
      config: this.config,
      streamingConfig: this.streamingConfig,
      queueLength: this.audioQueue.length,
      mockMode: this.mockMode,
      stats: this.stats
    };
    
    // Add WASM-specific status
    if (this.whisperWrapper) {
      const whisperStats = this.whisperWrapper.getStats();
      baseStatus.whisper = {
        modelLoaded: whisperStats.modelLoaded,
        isProcessing: whisperStats.isProcessing,
        stats: whisperStats
      };
    }
    
    if (this.wasmService) {
      baseStatus.wasm = {
        loadedModules: this.wasmService.isModuleLoaded('whisper'),
        memoryUsage: this.wasmService.getMemoryUsage()
      };
    }
    
    return baseStatus;
  }

  // Voice Activity Detection
  detectVoiceActivity(audioData) {
    if (this.mockMode) {
      // Simple energy-based VAD for mock mode
      return audioData.level > 0.01;
    }
    
    // Use Whisper wrapper's VAD
    if (this.whisperWrapper) {
      return this.whisperWrapper.detectVoiceActivity(audioData.data, 0.01);
    }
    
    // Fallback to simple energy-based VAD
    return audioData.level > 0.01;
  }

  // Model management methods
  async loadModel(modelPath) {
    if (this.whisperWrapper) {
      console.log(`[TranscriptionEngine] Loading model: ${modelPath}`);
      await this.whisperWrapper.loadModel(modelPath);
      console.log('[TranscriptionEngine] Model loaded successfully');
    } else {
      throw new Error('Whisper wrapper not initialized');
    }
  }

  async unloadModel() {
    if (this.whisperWrapper) {
      console.log('[TranscriptionEngine] Unloading model...');
      this.whisperWrapper.destroy();
      this.whisperWrapper = null;
      console.log('[TranscriptionEngine] Model unloaded successfully');
    }
    
    if (this.wasmService) {
      this.wasmService.unloadModule('whisper');
    }
  }

  getSupportedLanguages() {
    if (this.mockMode) {
      return ['en', 'es', 'fr', 'de'];
    }
    
    // Will return actual supported languages in production
    return ['en'];
  }

  getSupportedModelSizes() {
    return ['tiny', 'base'];
  }

  getStats() {
    return {
      modelLoadTime: this.stats.modelLoadTime,
      totalProcessingTime: this.stats.totalProcessingTime,
      processedSegments: this.stats.processedSegments,
      averageRTF: this.stats.averageRTF,
      mockMode: this.mockMode,
      isInitialized: this.isInitialized,
      isRunning: this.isRunning
    };
  }
}