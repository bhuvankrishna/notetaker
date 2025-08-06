/**
 * Audio Format Converter
 * High-performance audio format conversion utilities for the Voice Note Taker
 * Optimized for real-time processing with minimal memory allocation
 */

export class AudioFormatConverter {
  constructor(options = {}) {
    // Default configuration
    this.config = {
      // Common sample rates
      inputSampleRate: options.inputSampleRate || 48000,
      outputSampleRate: options.outputSampleRate || 16000,
      
      // Channel configuration
      inputChannels: options.inputChannels || 1,
      outputChannels: options.outputChannels || 1,
      
      // Buffer sizes
      inputBufferSize: options.inputBufferSize || 4096,
      outputBufferSize: options.outputBufferSize || Math.ceil(4096 * 16000 / 48000),
      
      // Quality settings
      interpolationType: options.interpolationType || 'linear', // 'linear', 'cubic'
      antiAliasing: options.antiAliasing !== false,
      
      // Performance settings
      usePreallocatedBuffers: options.usePreallocatedBuffers !== false,
      maxBufferPoolSize: options.maxBufferPoolSize || 10
    };
    
    // Pre-calculate conversion ratio
    this.conversionRatio = this.config.inputSampleRate / this.config.outputSampleRate;
    
    // Pre-allocated buffer pool for performance
    this.bufferPool = {
      input: [],
      output: [],
      temp: []
    };
    
    // Initialize buffer pool
    if (this.config.usePreallocatedBuffers) {
      this.initializeBufferPool();
    }
    
    // Resampling state for continuous processing
    this.resamplingState = {
      phase: 0,
      lastSamples: new Float32Array(this.config.inputChannels),
      history: new Float32Array(4), // For cubic interpolation
      historyIndex: 0
    };
    
    // Performance monitoring
    this.stats = {
      conversionsPerformed: 0,
      totalProcessingTime: 0,
      averageProcessingTime: 0,
      maxProcessingTime: 0,
      minProcessingTime: Infinity,
      bufferPoolHits: 0,
      bufferPoolMisses: 0
    };
    
    console.log('[AudioFormatConverter] Initialized with config:', this.config);
  }

  /**
   * Initialize pre-allocated buffer pool
   */
  initializeBufferPool() {
    const { maxBufferPoolSize, inputBufferSize, outputBufferSize, inputChannels } = this.config;
    
    // Create input buffers
    for (let i = 0; i < maxBufferPoolSize; i++) {
      this.bufferPool.input.push(new Float32Array(inputBufferSize));
      this.bufferPool.output.push(new Float32Array(outputBufferSize));
      this.bufferPool.temp.push(new Float32Array(Math.max(inputBufferSize, outputBufferSize)));
    }
    
    console.log('[AudioFormatConverter] Buffer pool initialized with', maxBufferPoolSize, 'buffers');
  }

  /**
   * Get a buffer from the pool or create a new one
   */
  getBuffer(type, size) {
    const pool = this.bufferPool[type];
    
    if (pool && pool.length > 0) {
      const buffer = pool.pop();
      if (buffer.length >= size) {
        this.stats.bufferPoolHits++;
        return buffer.subarray(0, size);
      } else {
        // Return buffer to pool and create new one
        pool.push(buffer);
      }
    }
    
    this.stats.bufferPoolMisses++;
    return new Float32Array(size);
  }

  /**
   * Return a buffer to the pool
   */
  returnBuffer(type, buffer) {
    const pool = this.bufferPool[type];
    
    if (pool && pool.length < this.config.maxBufferPoolSize) {
      pool.push(buffer);
    }
  }

  /**
   * Convert audio format with sample rate conversion
   */
  convert(inputData, inputMetadata = {}) {
    const startTime = performance.now();
    
    try {
      // Extract metadata
      const inputSampleRate = inputMetadata.sampleRate || this.config.inputSampleRate;
      const inputChannels = inputMetadata.channels || this.config.inputChannels;
      const inputLength = inputData.length;
      
      // Calculate output length
      const outputLength = Math.ceil(inputLength / this.conversionRatio);
      
      // Get output buffer
      const outputData = this.getBuffer('output', outputLength);
      
      // Perform conversion based on requirements
      let result;
      
      if (inputSampleRate === this.config.outputSampleRate) {
        // No resampling needed, just copy/format
        result = this.formatConvert(inputData, outputData, inputChannels);
      } else {
        // Resample audio
        result = this.resample(inputData, outputData, inputLength, outputLength);
      }
      
      // Update statistics
      const processingTime = performance.now() - startTime;
      this.updateStats(processingTime);
      
      return {
        data: result,
        metadata: {
          sampleRate: this.config.outputSampleRate,
          channels: this.config.outputChannels,
          length: result.length,
          originalLength: inputLength,
          processingTime: processingTime
        }
      };
      
    } catch (error) {
      console.error('[AudioFormatConverter] Conversion error:', error);
      throw error;
    }
  }

  /**
   * High-performance linear interpolation resampling
   */
  resample(inputData, outputBuffer, inputLength, outputLength) {
    const ratio = this.conversionRatio;
    const { phase } = this.resamplingState;
    
    switch (this.config.interpolationType) {
      case 'cubic':
        return this.resampleCubic(inputData, outputBuffer, inputLength, outputLength, ratio, phase);
      case 'linear':
      default:
        return this.resampleLinear(inputData, outputBuffer, inputLength, outputLength, ratio, phase);
    }
  }

  /**
   * Linear interpolation resampling (fast)
   */
  resampleLinear(inputData, outputBuffer, inputLength, outputLength, ratio, phase) {
    let currentPhase = phase;
    
    for (let i = 0; i < outputLength; i++) {
      const inputIndex = i * ratio + currentPhase;
      const inputIndexFloor = Math.floor(inputIndex);
      const inputIndexCeil = Math.min(inputIndexFloor + 1, inputLength - 1);
      
      if (inputIndexFloor >= inputLength) {
        // Use last sample for extrapolation
        outputBuffer[i] = this.resamplingState.lastSamples[0];
      } else {
        const fraction = inputIndex - inputIndexFloor;
        const sample1 = inputData[inputIndexFloor];
        const sample2 = inputData[inputIndexCeil];
        
        // Linear interpolation
        outputBuffer[i] = sample1 * (1 - fraction) + sample2 * fraction;
      }
    }
    
    // Update state for next conversion
    this.resamplingState.phase = (currentPhase + outputLength * ratio) % 1.0;
    if (inputLength > 0) {
      this.resamplingState.lastSamples[0] = inputData[inputLength - 1];
    }
    
    return outputBuffer.subarray(0, outputLength);
  }

  /**
   * Cubic interpolation resampling (higher quality)
   */
  resampleCubic(inputData, outputBuffer, inputLength, outputLength, ratio, phase) {
    let currentPhase = phase;
    
    for (let i = 0; i < outputLength; i++) {
      const inputIndex = i * ratio + currentPhase;
      const inputIndexFloor = Math.floor(inputIndex);
      
      // Get 4 samples for cubic interpolation
      const x = inputIndex - inputIndexFloor;
      const s0 = this.getSampleWithHistory(inputData, inputIndexFloor - 1, inputLength);
      const s1 = this.getSampleWithHistory(inputData, inputIndexFloor, inputLength);
      const s2 = this.getSampleWithHistory(inputData, inputIndexFloor + 1, inputLength);
      const s3 = this.getSampleWithHistory(inputData, inputIndexFloor + 2, inputLength);
      
      // Catmull-Rom cubic interpolation
      const a = -0.5 * s0 + 1.5 * s1 - 1.5 * s2 + 0.5 * s3;
      const b = s0 - 2.5 * s1 + 2 * s2 - 0.5 * s3;
      const c = -0.5 * s0 + 0.5 * s2;
      const d = s1;
      
      outputBuffer[i] = a * x * x * x + b * x * x + c * x + d;
    }
    
    // Update state
    this.resamplingState.phase = (currentPhase + outputLength * ratio) % 1.0;
    this.updateHistory(inputData, inputLength);
    
    return outputBuffer.subarray(0, outputLength);
  }

  /**
   * Get sample with proper boundary handling and history
   */
  getSampleWithHistory(inputData, index, inputLength) {
    if (index < 0) {
      // Use history buffer
      const historyIndex = (this.resamplingState.historyIndex + index + 4) % 4;
      return this.resamplingState.history[historyIndex];
    } else if (index >= inputLength) {
      // Use last sample or zero
      return inputLength > 0 ? inputData[inputLength - 1] : 0;
    } else {
      return inputData[index];
    }
  }

  /**
   * Update history buffer for cubic interpolation
   */
  updateHistory(inputData, inputLength) {
    if (inputLength >= 4) {
      // Copy last 4 samples to history
      for (let i = 0; i < 4; i++) {
        this.resamplingState.history[i] = inputData[inputLength - 4 + i];
      }
    }
  }

  /**
   * Format conversion without resampling
   */
  formatConvert(inputData, outputBuffer, inputChannels) {
    const outputChannels = this.config.outputChannels;
    const inputLength = inputData.length;
    const samplesPerChannel = Math.floor(inputLength / inputChannels);
    
    if (inputChannels === outputChannels) {
      // Direct copy
      outputBuffer.set(inputData.subarray(0, Math.min(inputLength, outputBuffer.length)));
      return outputBuffer.subarray(0, inputLength);
    } else if (inputChannels > outputChannels) {
      // Downmix (e.g., stereo to mono)
      return this.downmixChannels(inputData, outputBuffer, inputChannels, outputChannels, samplesPerChannel);
    } else {
      // Upmix (e.g., mono to stereo)
      return this.upmixChannels(inputData, outputBuffer, inputChannels, outputChannels, samplesPerChannel);
    }
  }

  /**
   * Downmix multiple channels to fewer channels
   */
  downmixChannels(inputData, outputBuffer, inputChannels, outputChannels, samplesPerChannel) {
    const outputLength = samplesPerChannel * outputChannels;
    
    if (outputChannels === 1) {
      // Mix to mono
      for (let i = 0; i < samplesPerChannel; i++) {
        let sum = 0;
        for (let ch = 0; ch < inputChannels; ch++) {
          sum += inputData[i * inputChannels + ch];
        }
        outputBuffer[i] = sum / inputChannels;
      }
    } else {
      // General downmixing (simplified)
      for (let i = 0; i < samplesPerChannel; i++) {
        for (let outCh = 0; outCh < outputChannels; outCh++) {
          let sum = 0;
          const channelsPerOutput = Math.ceil(inputChannels / outputChannels);
          
          for (let inCh = outCh * channelsPerOutput; inCh < Math.min((outCh + 1) * channelsPerOutput, inputChannels); inCh++) {
            sum += inputData[i * inputChannels + inCh];
          }
          
          outputBuffer[i * outputChannels + outCh] = sum / channelsPerOutput;
        }
      }
    }
    
    return outputBuffer.subarray(0, outputLength);
  }

  /**
   * Upmix fewer channels to more channels
   */
  upmixChannels(inputData, outputBuffer, inputChannels, outputChannels, samplesPerChannel) {
    const outputLength = samplesPerChannel * outputChannels;
    
    if (inputChannels === 1 && outputChannels === 2) {
      // Mono to stereo
      for (let i = 0; i < samplesPerChannel; i++) {
        const sample = inputData[i];
        outputBuffer[i * 2] = sample;     // Left
        outputBuffer[i * 2 + 1] = sample; // Right
      }
    } else {
      // General upmixing (duplicate channels)
      for (let i = 0; i < samplesPerChannel; i++) {
        for (let outCh = 0; outCh < outputChannels; outCh++) {
          const inCh = outCh % inputChannels;
          outputBuffer[i * outputChannels + outCh] = inputData[i * inputChannels + inCh];
        }
      }
    }
    
    return outputBuffer.subarray(0, outputLength);
  }

  /**
   * Convert batch of audio buffers efficiently
   */
  convertBatch(audioBuffers, callback) {
    const results = [];
    const batchStartTime = performance.now();
    
    for (let i = 0; i < audioBuffers.length; i++) {
      try {
        const result = this.convert(audioBuffers[i].data, audioBuffers[i].metadata);
        results.push(result);
        
        // Call progress callback if provided
        if (callback) {
          callback({
            index: i,
            total: audioBuffers.length,
            result: result,
            progress: (i + 1) / audioBuffers.length
          });
        }
      } catch (error) {
        console.error(`[AudioFormatConverter] Error converting buffer ${i}:`, error);
        results.push({ error: error.message });
      }
    }
    
    const batchProcessingTime = performance.now() - batchStartTime;
    
    console.log(`[AudioFormatConverter] Batch conversion completed: ${audioBuffers.length} buffers in ${batchProcessingTime.toFixed(2)}ms`);
    
    return {
      results: results,
      batchProcessingTime: batchProcessingTime,
      averagePerBuffer: batchProcessingTime / audioBuffers.length
    };
  }

  /**
   * Update performance statistics
   */
  updateStats(processingTime) {
    this.stats.conversionsPerformed++;
    this.stats.totalProcessingTime += processingTime;
    this.stats.averageProcessingTime = this.stats.totalProcessingTime / this.stats.conversionsPerformed;
    this.stats.maxProcessingTime = Math.max(this.stats.maxProcessingTime, processingTime);
    this.stats.minProcessingTime = Math.min(this.stats.minProcessingTime, processingTime);
  }

  /**
   * Get performance statistics
   */
  getStats() {
    return {
      ...this.stats,
      bufferPoolEfficiency: this.stats.bufferPoolHits / (this.stats.bufferPoolHits + this.stats.bufferPoolMisses),
      config: this.config
    };
  }

  /**
   * Reset converter state
   */
  reset() {
    // Reset resampling state
    this.resamplingState.phase = 0;
    this.resamplingState.lastSamples.fill(0);
    this.resamplingState.history.fill(0);
    this.resamplingState.historyIndex = 0;
    
    // Reset statistics
    this.stats = {
      conversionsPerformed: 0,
      totalProcessingTime: 0,
      averageProcessingTime: 0,
      maxProcessingTime: 0,
      minProcessingTime: Infinity,
      bufferPoolHits: 0,
      bufferPoolMisses: 0
    };
    
    console.log('[AudioFormatConverter] Reset completed');
  }

  /**
   * Update converter configuration
   */
  updateConfig(newConfig) {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };
    
    // Recalculate conversion ratio if sample rates changed
    if (newConfig.inputSampleRate || newConfig.outputSampleRate) {
      this.conversionRatio = this.config.inputSampleRate / this.config.outputSampleRate;
    }
    
    // Reinitialize buffer pool if buffer sizes changed
    if (newConfig.inputBufferSize || newConfig.outputBufferSize || newConfig.maxBufferPoolSize) {
      this.bufferPool = { input: [], output: [], temp: [] };
      if (this.config.usePreallocatedBuffers) {
        this.initializeBufferPool();
      }
    }
    
    console.log('[AudioFormatConverter] Configuration updated:', {
      old: oldConfig,
      new: this.config
    });
  }

  /**
   * Clean up resources
   */
  destroy() {
    // Clear buffer pools
    this.bufferPool.input = [];
    this.bufferPool.output = [];
    this.bufferPool.temp = [];
    
    console.log('[AudioFormatConverter] Destroyed');
  }
}

/**
 * Utility functions for common audio format operations
 */
export class AudioFormatUtils {
  /**
   * Convert Float32Array to Int16Array (PCM)
   */
  static float32ToInt16(float32Array) {
    const int16Array = new Int16Array(float32Array.length);
    
    for (let i = 0; i < float32Array.length; i++) {
      // Clamp to [-1, 1] and convert to 16-bit
      const clamped = Math.max(-1, Math.min(1, float32Array[i]));
      int16Array[i] = Math.round(clamped * 32767);
    }
    
    return int16Array;
  }

  /**
   * Convert Int16Array to Float32Array
   */
  static int16ToFloat32(int16Array) {
    const float32Array = new Float32Array(int16Array.length);
    
    for (let i = 0; i < int16Array.length; i++) {
      float32Array[i] = int16Array[i] / 32768;
    }
    
    return float32Array;
  }

  /**
   * Normalize audio data to prevent clipping
   */
  static normalize(audioData, targetPeak = 0.95) {
    let maxAbs = 0;
    
    // Find maximum absolute value
    for (let i = 0; i < audioData.length; i++) {
      maxAbs = Math.max(maxAbs, Math.abs(audioData[i]));
    }
    
    if (maxAbs === 0) return audioData;
    
    // Calculate normalization factor
    const factor = targetPeak / maxAbs;
    
    // Apply normalization
    const normalized = new Float32Array(audioData.length);
    for (let i = 0; i < audioData.length; i++) {
      normalized[i] = audioData[i] * factor;
    }
    
    return normalized;
  }

  /**
   * Apply simple high-pass filter
   */
  static highPassFilter(audioData, cutoffFreq, sampleRate) {
    const rc = 1.0 / (cutoffFreq * 2 * Math.PI);
    const dt = 1.0 / sampleRate;
    const alpha = rc / (rc + dt);
    
    const filtered = new Float32Array(audioData.length);
    let prevInput = 0;
    let prevOutput = 0;
    
    for (let i = 0; i < audioData.length; i++) {
      filtered[i] = alpha * (prevOutput + audioData[i] - prevInput);
      prevInput = audioData[i];
      prevOutput = filtered[i];
    }
    
    return filtered;
  }

  /**
   * Calculate audio RMS level
   */
  static calculateRMS(audioData) {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  }
}