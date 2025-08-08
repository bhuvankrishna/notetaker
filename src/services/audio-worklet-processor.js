/**
 * Enhanced Audio Worklet Processor with Advanced VAD Integration
 * Handles continuous audio capture with high-performance circular buffers
 * Integrates Silero VAD and Energy-based VAD for optimal speech detection
 * Designed for offline voice note-taking with minimal latency
 */

class VoiceNoteAudioProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    
    // Configuration from options
    const config = options?.processorOptions || {};
    
    // Core configuration
    this.inputSampleRate = config.inputSampleRate || 48000;
    this.outputSampleRate = config.outputSampleRate || 16000;
    this.channels = config.channels || 1;
    this.bufferSize = config.bufferSize || 4096;
    this.vadThreshold = config.vadThreshold || 0.01;
    this.vadEnabled = config.vadEnabled !== false;
    
    // Enhanced VAD configuration
    this.vadType = config.vadType || 'hybrid'; // 'silero', 'energy', 'hybrid'
    this.vadSensitivity = config.vadSensitivity || 0.5;
    this.vadMinSpeechFrames = config.vadMinSpeechFrames || 3;
    this.vadMinSilenceFrames = config.vadMinSilenceFrames || 5;
    
    // Performance targeting
    this.targetProcessingTime = 8.0; // 8ms max processing time (more realistic for complex VAD)
    this.realTimeMultiplier = 2.5; // Target 2.5x real-time performance
    this.performanceOptimization = {
      skipVADEveryNthFrame: 2, // Process VAD every 2nd frame for better performance
      frameSkipCounter: 0,
      reducedProcessingMode: false
    };
    
    // Circular buffer for efficient audio storage
    this.circularBufferSize = Math.max(this.inputSampleRate * 10, 65536); // 10 seconds buffer
    this.circularBuffer = new Float32Array(this.circularBufferSize);
    this.writeIndex = 0;
    this.readIndex = 0;
    this.availableData = 0;
    
    // Double buffering for smooth audio flow
    this.processingBuffer = new Float32Array(this.bufferSize);
    this.outputBuffer = new Float32Array(Math.ceil(this.bufferSize * this.outputSampleRate / this.inputSampleRate));
    
    // Sample rate conversion state
    this.resampleRatio = this.inputSampleRate / this.outputSampleRate;
    this.resamplePhase = 0;
    this.lastSample = 0;
    
    // Pre-allocated arrays for performance
    this.tempBuffer = new Float32Array(this.bufferSize);
    this.frameBuffer = new Float32Array(128); // Worklet processes 128-sample frames
    
    // Enhanced Voice Activity Detection state
    this.vadWindowSize = 512;
    this.vadWindow = new Float32Array(this.vadWindowSize);
    this.vadAccumulator = new Float32Array(this.vadWindowSize);
    this.vadWindowIndex = 0;
    this.vadAccumulatorIndex = 0;
    this.vadHistory = new Array(10).fill(false);
    this.vadHistoryIndex = 0;
    
    // VAD algorithm implementations
    this.energyVAD = {
      enabled: true,
      smoothedEnergy: 0,
      backgroundEnergy: 0,
      adaptiveThreshold: this.vadThreshold,
      speechFrames: 0,
      silenceFrames: 0,
      isInSpeech: false,
      confidence: 0
    };
    
    // Silero VAD state (if enabled)
    this.sileroVAD = {
      enabled: false,
      ready: false,
      confidence: 0,
      isInSpeech: false,
      bufferAccumulator: new Float32Array(this.vadWindowSize),
      bufferIndex: 0
    };
    
    // VAD combination and decision making
    this.vadDecision = {
      currentVoiceActivity: false,
      combinedConfidence: 0,
      energyWeight: 0.6,
      sileroWeight: 0.4,
      smoothingFactor: 0.3,
      hysteresisEnabled: true
    };
    
    // Audio segmentation for Whisper
    this.audioSegmentation = {
      enabled: true,
      currentSegment: null,
      segmentBuffer: new Float32Array(this.outputSampleRate * 30), // 30 second max segments
      segmentIndex: 0,
      minSegmentLength: this.outputSampleRate * 1, // 1 second minimum
      maxSegmentLength: this.outputSampleRate * 30, // 30 second maximum
      silenceTimeout: this.outputSampleRate * 2, // 2 second silence timeout
      lastSpeechFrame: 0,
      segmentId: 0
    };
    
    // Performance monitoring
    this.processCount = 0;
    this.totalProcessingTime = 0;
    this.maxProcessingTime = 0;
    this.minProcessingTime = Infinity;
    
    // Audio level calculation
    this.audioLevelWindow = new Float32Array(256);
    this.audioLevelIndex = 0;
    
    // State management
    this.isProcessing = true;
    this.bufferUnderrunCount = 0;
    this.bufferOverrunCount = 0;
    
    // Initialize timing fallback
    this.startTime = Date.now();
    this.frameCounter = 0;
    
    // Setup message handling
    this.port.onmessage = this.handleMessage.bind(this);
    
    console.log('[AudioWorkletProcessor] Initialized with config:', {
      inputSampleRate: this.inputSampleRate,
      outputSampleRate: this.outputSampleRate,
      bufferSize: this.bufferSize,
      circularBufferSize: this.circularBufferSize,
      vadEnabled: this.vadEnabled
    });
  }

  /**
   * Main processing function called by Web Audio API
   * Processes 128-sample blocks at ~2.67ms intervals (48kHz)
   */
  process(inputs, outputs, parameters) {
    const startTime = this.getTimestamp();
    
    try {
      // Get input audio data
      const input = inputs[0];
      if (!input || !input[0] || input[0].length === 0) {
        return this.isProcessing;
      }
      
      const inputChannel = input[0]; // Use first channel
      const frameSize = inputChannel.length; // Usually 128 samples
      
      // Copy to frame buffer for processing
      this.frameBuffer.set(inputChannel);
      
      // Process the audio frame
      this.processAudioFrame(this.frameBuffer, frameSize);
      
      // Calculate processing time and update stats
      const processingTime = this.getTimestamp() - startTime;
      this.updatePerformanceStats(processingTime);
      
      // Check if processing time significantly exceeds target (reduce warning noise)
      if (processingTime > this.targetProcessingTime * 1.5) {
        console.warn(`[AudioWorkletProcessor] Processing time significantly exceeded target: ${processingTime.toFixed(2)}ms > ${this.targetProcessingTime}ms`);
        
        // Enable reduced processing mode if consistently over target
        if (processingTime > this.targetProcessingTime * 2) {
          this.performanceOptimization.reducedProcessingMode = true;
          this.performanceOptimization.skipVADEveryNthFrame = 4; // Skip more frames
        }
      }
      
      return this.isProcessing;
      
    } catch (error) {
      console.error('[AudioWorkletProcessor] Error in process():', error);
      this.sendMessage({
        type: 'error',
        error: error.message,
        timestamp: this.getTimestamp()
      });
      return false;
    }
  }

  /**
   * Process a single audio frame (typically 128 samples) with enhanced VAD
   */
  processAudioFrame(frameData, frameSize) {
    // Increment frame counter for timing
    this.frameCounter++;
    
    // Add to circular buffer
    this.writeToCircularBuffer(frameData, frameSize);
    
    // Calculate audio level for this frame
    const audioLevel = this.calculateAudioLevel(frameData, frameSize);
    
    // Update audio level window for smoother visualization
    this.audioLevelWindow[this.audioLevelIndex] = audioLevel;
    this.audioLevelIndex = (this.audioLevelIndex + 1) % this.audioLevelWindow.length;
    
    // Enhanced Voice Activity Detection with performance optimization
    let vadResult;
    this.performanceOptimization.frameSkipCounter++;
    
    if (this.vadEnabled && this.performanceOptimization.frameSkipCounter >= this.performanceOptimization.skipVADEveryNthFrame) {
      vadResult = this.processEnhancedVAD(frameData, frameSize, audioLevel);
      this.performanceOptimization.frameSkipCounter = 0;
    } else if (this.vadEnabled) {
      // Use cached result with updated audio level for skipped frames
      vadResult = {
        isVoice: this.vadDecision.currentVoiceActivity,
        confidence: this.vadDecision.combinedConfidence,
        energyVAD: this.energyVAD.isInSpeech,
        sileroVAD: this.sileroVAD.isInSpeech,
        combinedScore: this.vadDecision.combinedConfidence
      };
    } else {
      vadResult = {
        isVoice: true,
        confidence: 1.0,
        energyVAD: true,
        sileroVAD: true,
        combinedScore: 1.0
      };
    }
    
    // Update VAD history for stability
    this.vadHistory[this.vadHistoryIndex] = vadResult.isVoice;
    this.vadHistoryIndex = (this.vadHistoryIndex + 1) % this.vadHistory.length;
    
    // Determine stable voice activity (majority vote)
    const voiceCount = this.vadHistory.reduce((sum, val) => sum + (val ? 1 : 0), 0);
    const stableVoiceActivity = voiceCount > this.vadHistory.length / 2;
    
    // Process audio segmentation for Whisper
    if (this.audioSegmentation.enabled) {
      this.processAudioSegmentation(frameData, frameSize, stableVoiceActivity, vadResult.confidence);
    }
    
    // Check if we have enough data to process
    if (this.availableData >= this.bufferSize) {
      this.processBufferedAudio();
    }
    
    // Send real-time data to main thread
    this.sendMessage({
      type: 'audioData',
      data: {
        audioLevel: this.getSmoothedAudioLevel(),
        voiceActivity: stableVoiceActivity,
        voiceConfidence: vadResult.confidence,
        energyVAD: vadResult.energyVAD,
        sileroVAD: vadResult.sileroVAD,
        vadType: this.vadType,
        bufferUtilization: this.availableData / this.circularBufferSize,
        timestamp: this.getTimestamp()
      }
    });
  }

  /**
   * Write audio data to circular buffer
   */
  writeToCircularBuffer(audioData, length) {
    for (let i = 0; i < length; i++) {
      this.circularBuffer[this.writeIndex] = audioData[i];
      this.writeIndex = (this.writeIndex + 1) % this.circularBufferSize;
      
      // Check for buffer overrun
      if (this.availableData < this.circularBufferSize) {
        this.availableData++;
      } else {
        // Buffer full, advance read index (lose oldest data)
        this.readIndex = (this.readIndex + 1) % this.circularBufferSize;
        this.bufferOverrunCount++;
      }
    }
  }

  /**
   * Read audio data from circular buffer
   */
  readFromCircularBuffer(outputBuffer, length) {
    let samplesRead = 0;
    const maxRead = Math.min(length, this.availableData);
    
    for (let i = 0; i < maxRead; i++) {
      outputBuffer[i] = this.circularBuffer[this.readIndex];
      this.readIndex = (this.readIndex + 1) % this.circularBufferSize;
      samplesRead++;
    }
    
    this.availableData -= samplesRead;
    
    // Fill remaining with zeros if underrun
    if (samplesRead < length) {
      for (let i = samplesRead; i < length; i++) {
        outputBuffer[i] = 0;
      }
      this.bufferUnderrunCount++;
    }
    
    return samplesRead;
  }

  /**
   * Process buffered audio data
   */
  processBufferedAudio() {
    // Read buffered data
    const samplesRead = this.readFromCircularBuffer(this.processingBuffer, this.bufferSize);
    
    if (samplesRead < this.bufferSize) {
      return; // Not enough data
    }
    
    // Apply sample rate conversion if needed
    let processedData;
    if (this.inputSampleRate !== this.outputSampleRate) {
      processedData = this.resampleAudio(this.processingBuffer, this.bufferSize);
    } else {
      processedData = new Float32Array(this.processingBuffer);
    }
    
    // Send processed audio to main thread
    this.sendMessage({
      type: 'processedAudio',
      data: {
        audio: processedData,
        sampleRate: this.outputSampleRate,
        channels: this.channels,
        timestamp: this.getTimestamp(),
        originalLength: this.bufferSize,
        processedLength: processedData.length
      }
    });
  }

  /**
   * High-performance linear interpolation resampling
   */
  resampleAudio(inputData, inputLength) {
    const outputLength = Math.ceil(inputLength / this.resampleRatio);
    const outputData = this.outputBuffer.length >= outputLength ? 
      this.outputBuffer.subarray(0, outputLength) : 
      new Float32Array(outputLength);
    
    for (let i = 0; i < outputLength; i++) {
      const inputIndex = i * this.resampleRatio + this.resamplePhase;
      const inputIndexFloor = Math.floor(inputIndex);
      const inputIndexCeil = Math.min(inputIndexFloor + 1, inputLength - 1);
      
      if (inputIndexFloor >= inputLength) {
        outputData[i] = this.lastSample;
      } else {
        const fraction = inputIndex - inputIndexFloor;
        const sample1 = inputData[inputIndexFloor];
        const sample2 = inputData[inputIndexCeil];
        
        // Linear interpolation
        outputData[i] = sample1 * (1 - fraction) + sample2 * fraction;
      }
    }
    
    // Update phase for next block
    this.resamplePhase = (this.resamplePhase + outputLength * this.resampleRatio) % 1.0;
    this.lastSample = inputData[inputLength - 1];
    
    return outputData;
  }

  /**
   * Calculate audio level using RMS
   */
  calculateAudioLevel(audioData, length) {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / length);
  }

  /**
   * Get smoothed audio level from window
   */
  getSmoothedAudioLevel() {
    let sum = 0;
    for (let i = 0; i < this.audioLevelWindow.length; i++) {
      sum += this.audioLevelWindow[i];
    }
    return sum / this.audioLevelWindow.length;
  }

  /**
   * Enhanced Voice Activity Detection with multiple algorithms
   */
  processEnhancedVAD(audioData, length, audioLevel) {
    // Add audio to VAD accumulator
    this.addToVADAccumulator(audioData, length);
    
    // Process Energy-based VAD
    const energyResult = this.processEnergyVAD(audioData, length, audioLevel);
    
    // Process Silero VAD if enabled and ready
    let sileroResult = { isVoice: false, confidence: 0 };
    if (this.sileroVAD.enabled && this.sileroVAD.ready) {
      sileroResult = this.processSileroVAD(audioData, length);
    }
    
    // Combine VAD results
    const combinedResult = this.combineVADResults(energyResult, sileroResult);
    
    return combinedResult;
  }
  
  /**
   * Add audio data to VAD accumulator for batch processing
   */
  addToVADAccumulator(audioData, length) {
    const remaining = this.vadWindowSize - this.vadAccumulatorIndex;
    const toCopy = Math.min(length, remaining);
    
    // Copy audio data to accumulator
    for (let i = 0; i < toCopy; i++) {
      this.vadAccumulator[this.vadAccumulatorIndex + i] = audioData[i];
    }
    
    this.vadAccumulatorIndex += toCopy;
    
    // If we have excess data, process in next frame
    if (length > toCopy) {
      // Shift existing data and add new data
      const shift = length - toCopy;
      for (let i = 0; i < this.vadWindowSize - shift; i++) {
        this.vadAccumulator[i] = this.vadAccumulator[i + shift];
      }
      
      for (let i = 0; i < shift; i++) {
        this.vadAccumulator[this.vadWindowSize - shift + i] = audioData[toCopy + i];
      }
      
      this.vadAccumulatorIndex = this.vadWindowSize;
    }
  }
  
  /**
   * Enhanced Energy-based VAD with adaptive thresholding
   */
  processEnergyVAD(audioData, length, audioLevel) {
    // Update VAD window
    for (let i = 0; i < Math.min(length, this.vadWindowSize); i++) {
      this.vadWindow[this.vadWindowIndex] = audioData[i];
      this.vadWindowIndex = (this.vadWindowIndex + 1) % this.vadWindowSize;
    }
    
    // Calculate spectral features
    let highFreqEnergy = 0;
    let zeroCrossings = 0;
    
    for (let i = 1; i < length; i++) {
      const diff = audioData[i] - audioData[i - 1];
      highFreqEnergy += diff * diff;
      
      // Count zero crossings
      if ((audioData[i] >= 0) !== (audioData[i - 1] >= 0)) {
        zeroCrossings++;
      }
    }
    
    highFreqEnergy = Math.sqrt(highFreqEnergy / (length - 1));
    const zeroCrossingRate = zeroCrossings / length;
    
    // Update smoothed energy
    const alpha = 0.3;
    this.energyVAD.smoothedEnergy = this.energyVAD.smoothedEnergy * (1 - alpha) + 
                                   audioLevel * alpha;
    
    // Update background energy during silence
    if (!this.energyVAD.isInSpeech && this.energyVAD.silenceFrames > 10) {
      const bgAlpha = 0.01;
      this.energyVAD.backgroundEnergy = this.energyVAD.backgroundEnergy * (1 - bgAlpha) + 
                                       this.energyVAD.smoothedEnergy * bgAlpha;
    }
    
    // Adapt threshold
    this.energyVAD.adaptiveThreshold = Math.max(
      this.vadThreshold,
      this.energyVAD.backgroundEnergy * 2.5
    );
    
    // Calculate combined features
    const energyScore = this.energyVAD.smoothedEnergy / this.energyVAD.adaptiveThreshold;
    const spectralScore = highFreqEnergy > 0.01 ? 1 : 0;
    const zcrScore = (zeroCrossingRate > 0.02 && zeroCrossingRate < 0.3) ? 1 : 0;
    
    const combinedScore = energyScore * 0.6 + spectralScore * 0.25 + zcrScore * 0.15;
    
    // Apply hysteresis
    const hysteresisThreshold = this.energyVAD.isInSpeech ? 0.7 : 1.0;
    const isVoice = combinedScore > hysteresisThreshold;
    
    // Update speech/silence tracking
    if (isVoice) {
      this.energyVAD.speechFrames++;
      this.energyVAD.silenceFrames = 0;
      
      if (!this.energyVAD.isInSpeech && this.energyVAD.speechFrames >= this.vadMinSpeechFrames) {
        this.energyVAD.isInSpeech = true;
      }
    } else {
      this.energyVAD.silenceFrames++;
      this.energyVAD.speechFrames = Math.max(0, this.energyVAD.speechFrames - 1);
      
      if (this.energyVAD.isInSpeech && this.energyVAD.silenceFrames >= this.vadMinSilenceFrames) {
        this.energyVAD.isInSpeech = false;
      }
    }
    
    // Calculate confidence
    this.energyVAD.confidence = Math.min(1.0, Math.max(0.0, 
      (combinedScore - 0.5) * 2 // Map 0.5-1.5 range to 0-1
    ));
    
    return {
      isVoice,
      confidence: this.energyVAD.confidence,
      energyLevel: audioLevel,
      spectralEnergy: highFreqEnergy,
      zeroCrossingRate,
      combinedScore
    };
  }
  
  /**
   * Process Silero VAD (placeholder for future ONNX integration)
   */
  processSileroVAD(audioData, length) {
    // Add audio to Silero buffer
    const remaining = this.vadWindowSize - this.sileroVAD.bufferIndex;
    const toCopy = Math.min(length, remaining);
    
    for (let i = 0; i < toCopy; i++) {
      this.sileroVAD.bufferAccumulator[this.sileroVAD.bufferIndex + i] = audioData[i];
    }
    
    this.sileroVAD.bufferIndex += toCopy;
    
    // Process when buffer is full
    if (this.sileroVAD.bufferIndex >= this.vadWindowSize) {
      // TODO: Implement actual Silero VAD inference
      // For now, return a placeholder result
      this.sileroVAD.confidence = 0.5;
      this.sileroVAD.isInSpeech = this.energyVAD.isInSpeech; // Use energy VAD as fallback
      this.sileroVAD.bufferIndex = 0; // Reset buffer
    }
    
    return {
      isVoice: this.sileroVAD.isInSpeech,
      confidence: this.sileroVAD.confidence
    };
  }
  
  /**
   * Combine results from different VAD algorithms
   */
  combineVADResults(energyResult, sileroResult) {
    let combinedConfidence;
    let finalDecision;
    
    if (this.vadType === 'energy') {
      combinedConfidence = energyResult.confidence;
      finalDecision = energyResult.isVoice;
    } else if (this.vadType === 'silero' && this.sileroVAD.ready) {
      combinedConfidence = sileroResult.confidence;
      finalDecision = sileroResult.isVoice;
    } else if (this.vadType === 'hybrid' && this.sileroVAD.ready) {
      // Weighted combination
      combinedConfidence = (energyResult.confidence * this.vadDecision.energyWeight) + 
                          (sileroResult.confidence * this.vadDecision.sileroWeight);
      
      // Both algorithms must agree for high confidence
      const energyStrong = energyResult.confidence > 0.7;
      const sileroStrong = sileroResult.confidence > 0.7;
      
      if (energyStrong && sileroStrong) {
        finalDecision = energyResult.isVoice && sileroResult.isVoice;
      } else {
        // Use the more confident algorithm
        finalDecision = energyResult.confidence > sileroResult.confidence ? 
                       energyResult.isVoice : sileroResult.isVoice;
      }
    } else {
      // Fallback to energy VAD
      combinedConfidence = energyResult.confidence;
      finalDecision = energyResult.isVoice;
    }
    
    // Apply smoothing
    const alpha = this.vadDecision.smoothingFactor;
    this.vadDecision.combinedConfidence = this.vadDecision.combinedConfidence * (1 - alpha) + 
                                         combinedConfidence * alpha;
    
    // Apply hysteresis if enabled
    if (this.vadDecision.hysteresisEnabled) {
      const hysteresisThreshold = this.vadDecision.currentVoiceActivity ? 0.3 : 0.6;
      finalDecision = this.vadDecision.combinedConfidence > hysteresisThreshold;
    }
    
    this.vadDecision.currentVoiceActivity = finalDecision;
    
    return {
      isVoice: finalDecision,
      confidence: this.vadDecision.combinedConfidence,
      energyVAD: energyResult.isVoice,
      sileroVAD: sileroResult.isVoice,
      combinedScore: combinedConfidence,
      energyConfidence: energyResult.confidence,
      sileroConfidence: sileroResult.confidence
    };
  }
  
  /**
   * Process audio segmentation for Whisper integration
   */
  processAudioSegmentation(frameData, frameSize, isVoice, confidence) {
    const seg = this.audioSegmentation;
    
    // Always add audio to segment buffer
    const remaining = seg.segmentBuffer.length - seg.segmentIndex;
    const toCopy = Math.min(frameSize, remaining);
    
    for (let i = 0; i < toCopy; i++) {
      seg.segmentBuffer[seg.segmentIndex + i] = frameData[i];
    }
    seg.segmentIndex += toCopy;
    
    if (isVoice && confidence > 0.5) {
      // Voice detected - update last speech frame
      seg.lastSpeechFrame = this.processCount;
      
      // Start new segment if none exists
      if (!seg.currentSegment) {
        seg.currentSegment = {
          id: ++seg.segmentId,
          startFrame: this.processCount,
          startIndex: Math.max(0, seg.segmentIndex - seg.minSegmentLength),
          confidence: confidence
        };
      }
    } else {
      // No voice or low confidence
      if (seg.currentSegment) {
        const silenceFrames = this.processCount - seg.lastSpeechFrame;
        const silenceDuration = silenceFrames * 128 / this.inputSampleRate;
        
        // Check if we should end the segment
        if (silenceDuration > 2.0 || // 2 second silence timeout
            seg.segmentIndex >= seg.maxSegmentLength) { // Max segment length
          
          this.finalizeAudioSegment();
        }
      }
    }
    
    // Handle buffer overflow
    if (seg.segmentIndex >= seg.segmentBuffer.length - 1024) {
      if (seg.currentSegment) {
        this.finalizeAudioSegment();
      } else {
        // Reset buffer if no active segment
        seg.segmentIndex = 0;
      }
    }
  }
  
  /**
   * Finalize current audio segment and send to main thread
   */
  finalizeAudioSegment() {
    const seg = this.audioSegmentation;
    
    if (!seg.currentSegment) return;
    
    const segmentLength = seg.segmentIndex - seg.currentSegment.startIndex;
    const segmentDuration = segmentLength / this.outputSampleRate;
    
    // Only finalize segments that meet minimum length
    if (segmentDuration >= 1.0) {
      const segmentAudio = new Float32Array(
        seg.segmentBuffer.subarray(seg.currentSegment.startIndex, seg.segmentIndex)
      );
      
      // Send segment to main thread for Whisper processing
      this.sendMessage({
        type: 'audioSegment',
        data: {
          id: seg.currentSegment.id,
          audio: segmentAudio,
          sampleRate: this.outputSampleRate,
          duration: segmentDuration,
          confidence: seg.currentSegment.confidence,
          timestamp: this.getTimestamp()
        }
      });
    }
    
    // Reset segment state
    seg.currentSegment = null;
    seg.segmentIndex = 0;
  }

  /**
   * Update performance statistics
   */
  updatePerformanceStats(processingTime) {
    this.processCount++;
    this.totalProcessingTime += processingTime;
    this.maxProcessingTime = Math.max(this.maxProcessingTime, processingTime);
    this.minProcessingTime = Math.min(this.minProcessingTime, processingTime);
    
    // Send performance stats every 1000 frames (~21 seconds at 48kHz)
    if (this.processCount % 1000 === 0) {
      this.sendMessage({
        type: 'performanceStats',
        data: {
          processCount: this.processCount,
          averageProcessingTime: this.totalProcessingTime / this.processCount,
          maxProcessingTime: this.maxProcessingTime,
          minProcessingTime: this.minProcessingTime,
          bufferUnderruns: this.bufferUnderrunCount,
          bufferOverruns: this.bufferOverrunCount,
          realTimeRatio: this.calculateRealTimeRatio()
        }
      });
    }
  }

  /**
   * Calculate real-time processing ratio
   */
  calculateRealTimeRatio() {
    const frameTime = 128 / this.inputSampleRate * 1000; // Frame time in ms
    const avgProcessingTime = this.totalProcessingTime / this.processCount;
    return frameTime / avgProcessingTime;
  }

  /**
   * Handle messages from main thread
   */
  handleMessage(event) {
    const { type, data } = event.data;
    
    switch (type) {
      case 'configure':
        this.updateConfiguration(data);
        break;
        
      case 'getStats':
        this.sendStats();
        break;
        
      case 'reset':
        this.resetProcessor();
        break;
        
      case 'pause':
        this.isProcessing = false;
        break;
        
      case 'resume':
        this.isProcessing = true;
        break;
        
      default:
        console.warn('[AudioWorkletProcessor] Unknown message type:', type);
    }
  }

  /**
   * Update processor configuration with enhanced VAD settings
   */
  updateConfiguration(config) {
    if (config.vadThreshold !== undefined) {
      this.vadThreshold = config.vadThreshold;
      this.energyVAD.adaptiveThreshold = config.vadThreshold;
    }
    
    if (config.vadEnabled !== undefined) {
      this.vadEnabled = config.vadEnabled;
    }
    
    if (config.vadType !== undefined) {
      this.vadType = config.vadType;
    }
    
    if (config.vadSensitivity !== undefined) {
      this.vadSensitivity = config.vadSensitivity;
      // Adjust thresholds based on sensitivity
      this.vadDecision.energyWeight = config.vadSensitivity;
      this.vadDecision.sileroWeight = 1.0 - config.vadSensitivity;
    }
    
    if (config.vadMinSpeechFrames !== undefined) {
      this.vadMinSpeechFrames = config.vadMinSpeechFrames;
    }
    
    if (config.vadMinSilenceFrames !== undefined) {
      this.vadMinSilenceFrames = config.vadMinSilenceFrames;
    }
    
    if (config.enableSileroVAD !== undefined) {
      this.sileroVAD.enabled = config.enableSileroVAD;
    }
    
    if (config.audioSegmentationEnabled !== undefined) {
      this.audioSegmentation.enabled = config.audioSegmentationEnabled;
    }
    
    if (config.bufferSize !== undefined && config.bufferSize !== this.bufferSize) {
      this.bufferSize = config.bufferSize;
      this.processingBuffer = new Float32Array(this.bufferSize);
      this.outputBuffer = new Float32Array(Math.ceil(this.bufferSize * this.outputSampleRate / this.inputSampleRate));
    }
    
    this.sendMessage({
      type: 'configurationUpdated',
      data: {
        vadThreshold: this.vadThreshold,
        vadEnabled: this.vadEnabled,
        vadType: this.vadType,
        vadSensitivity: this.vadSensitivity,
        vadMinSpeechFrames: this.vadMinSpeechFrames,
        vadMinSilenceFrames: this.vadMinSilenceFrames,
        sileroVADEnabled: this.sileroVAD.enabled,
        audioSegmentationEnabled: this.audioSegmentation.enabled,
        bufferSize: this.bufferSize
      }
    });
  }

  /**
   * Send current statistics
   */
  sendStats() {
    this.sendMessage({
      type: 'stats',
      data: {
        processCount: this.processCount,
        averageProcessingTime: this.processCount > 0 ? this.totalProcessingTime / this.processCount : 0,
        maxProcessingTime: this.maxProcessingTime,
        minProcessingTime: this.minProcessingTime === Infinity ? 0 : this.minProcessingTime,
        bufferUtilization: this.availableData / this.circularBufferSize,
        bufferUnderruns: this.bufferUnderrunCount,
        bufferOverruns: this.bufferOverrunCount,
        realTimeRatio: this.calculateRealTimeRatio(),
        isProcessing: this.isProcessing
      }
    });
  }

  /**
   * Reset processor state
   */
  resetProcessor() {
    // Reset buffers
    this.circularBuffer.fill(0);
    this.processingBuffer.fill(0);
    this.outputBuffer.fill(0);
    this.frameBuffer.fill(0);
    this.audioLevelWindow.fill(0);
    this.vadWindow.fill(0);
    
    // Reset indices
    this.writeIndex = 0;
    this.readIndex = 0;
    this.availableData = 0;
    this.audioLevelIndex = 0;
    this.vadWindowIndex = 0;
    this.vadHistoryIndex = 0;
    
    // Reset resampling state
    this.resamplePhase = 0;
    this.lastSample = 0;
    
    // Reset performance stats
    this.processCount = 0;
    this.totalProcessingTime = 0;
    this.maxProcessingTime = 0;
    this.minProcessingTime = Infinity;
    this.bufferUnderrunCount = 0;
    this.bufferOverrunCount = 0;
    
    // Reset timing
    this.startTime = Date.now();
    this.frameCounter = 0;
    
    // Reset VAD history
    this.vadHistory.fill(false);
    
    this.sendMessage({
      type: 'processorReset',
      timestamp: this.getTimestamp()
    });
  }

  /**
   * Get high-resolution timestamp (fallback for performance.now())
   */
  getTimestamp() {
    // Try performance.now() first, fallback to Date-based timing
    if (typeof performance !== 'undefined' && performance.now) {
      return performance.now();
    }
    
    // Fallback: Use Date.now() with frame-based estimation for sub-millisecond precision
    const frameTime = (this.frameCounter * 128 / this.inputSampleRate) * 1000; // Convert to ms
    return (Date.now() - this.startTime) + frameTime;
  }

  /**
   * Send message to main thread
   */
  sendMessage(message) {
    try {
      this.port.postMessage(message);
    } catch (error) {
      console.error('[AudioWorkletProcessor] Failed to send message:', error);
    }
  }
}

// Register the processor
registerProcessor('voice-note-audio-processor', VoiceNoteAudioProcessor);