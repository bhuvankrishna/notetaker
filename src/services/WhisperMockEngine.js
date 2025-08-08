/**
 * Mock Whisper Engine for development and fallback when WASM fails
 */

export class WhisperMockEngine {
  constructor() {
    this.isInitialized = false;
    this.modelLoaded = false;
    this.transcriptionCount = 0;
  }

  async initialize(modelPath, options = {}) {
    console.log('[WhisperMock] Initializing mock engine with model:', modelPath);
    
    // Simulate loading time
    await new Promise(resolve => setTimeout(resolve, 100));
    
    this.isInitialized = true;
    this.modelLoaded = true;
    
    return true;
  }

  async transcribe(audioData, options = {}) {
    if (!this.isInitialized) {
      throw new Error('Mock engine not initialized');
    }

    const startTime = performance.now();
    this.transcriptionCount++;

    // Simulate processing time based on audio length
    const audioLength = audioData.length;
    const duration = audioLength / 16000; // Assume 16kHz sample rate
    const processingTime = Math.min(duration * 100, 500); // Max 500ms processing time
    
    await new Promise(resolve => setTimeout(resolve, processingTime));

    // Generate mock transcription based on audio characteristics
    const mockText = this.generateMockTranscription(audioData, duration);
    
    const endTime = performance.now();
    const actualProcessingTime = endTime - startTime;

    return {
      text: mockText,
      segments: [
        {
          start: 0,
          end: duration,
          text: mockText,
          confidence: 0.85
        }
      ],
      language: 'en',
      confidence: 0.85,
      processingTime: actualProcessingTime,
      audioDuration: duration,
      rtf: actualProcessingTime / (duration * 1000), // Real-time factor
      metadata: {
        engine: 'mock',
        version: '1.0.0',
        transcriptionId: this.transcriptionCount
      }
    };
  }

  generateMockTranscription(audioData, duration) {
    // Analyze audio data to generate somewhat realistic mock text
    const rms = this.calculateRMS(audioData);
    const energy = rms * rms;
    
    if (energy < 0.001) {
      return "[No speech detected]";
    }
    
    const mockPhrases = [
      "Hello, this is a test transcription.",
      "The audio quality seems good for transcription.",
      "This is a mock response from the fallback engine.",
      "Real-time speech recognition is working.",
      "The system is processing your voice input.",
      "Audio capture and processing pipeline is functional.",
      "Voice activity has been detected and processed.",
      "The transcription engine is responding correctly."
    ];
    
    // Choose phrase based on audio characteristics and duration
    let phrase = mockPhrases[this.transcriptionCount % mockPhrases.length];
    
    if (duration < 1.0) {
      phrase = "Quick test.";
    } else if (duration > 10.0) {
      phrase = `${phrase} This appears to be a longer audio segment of ${duration.toFixed(1)} seconds.`;
    }
    
    return `[MOCK] ${phrase}`;
  }

  calculateRMS(audioData) {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  }

  destroy() {
    this.isInitialized = false;
    this.modelLoaded = false;
    console.log('[WhisperMock] Mock engine destroyed');
  }

  getStatus() {
    return {
      isInitialized: this.isInitialized,
      modelLoaded: this.modelLoaded,
      transcriptionCount: this.transcriptionCount,
      engine: 'mock'
    };
  }
}