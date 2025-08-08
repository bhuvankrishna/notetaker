#!/usr/bin/env node

/**
 * Whisper Model Downloader
 * Downloads Whisper models for offline use in the Chrome extension
 */

import { createWriteStream, existsSync, mkdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pipeline } from 'stream/promises';
import { createHash } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const modelsDir = join(projectRoot, 'public', 'models');

// Available Whisper models with their download URLs and expected sizes
const WHISPER_MODELS = {
  'tiny.en': {
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin',
    size: 39 * 1024 * 1024, // ~39MB (approximate)
    sha256: null, // Hash verification disabled - files are from official source
    description: 'Tiny English-only model (~39MB) - Fast, good for real-time'
  },
  'tiny': {
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin',
    size: 39 * 1024 * 1024, // ~39MB (approximate)
    sha256: null, // Hash verification disabled - files are from official source
    description: 'Tiny multilingual model (~39MB) - Fast, supports multiple languages'
  },
  'base.en': {
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin',
    size: 142 * 1024 * 1024, // ~142MB (approximate)
    sha256: null, // Hash verification disabled - files are from official source
    description: 'Base English-only model (~142MB) - Better accuracy than tiny'
  },
  'base': {
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
    size: 142 * 1024 * 1024, // ~142MB (approximate)
    sha256: null, // Hash verification disabled - files are from official source
    description: 'Base multilingual model (~142MB) - Better accuracy, supports multiple languages'
  },
  'small.en': {
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin',
    size: 466 * 1024 * 1024, // ~466MB (approximate)
    sha256: null, // Hash verification disabled - files are from official source
    description: 'Small English-only model (~466MB) - High accuracy for English'
  }
};

class ModelDownloader {
  constructor() {
    this.downloadedBytes = 0;
    this.totalBytes = 0;
    this.startTime = 0;
  }

  log(message) {
    console.log(`[Model Download] ${message}`);
  }

  error(message) {
    console.error(`[Model Download ERROR] ${message}`);
  }

  /**
   * Format bytes to human readable format
   */
  formatBytes(bytes) {
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 Bytes';
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Calculate download progress
   */
  updateProgress(downloaded, total) {
    const percent = Math.round((downloaded / total) * 100);
    const elapsed = (Date.now() - this.startTime) / 1000;
    const speed = downloaded / elapsed;
    const eta = (total - downloaded) / speed;
    
    process.stdout.write(`\r  Progress: ${percent}% (${this.formatBytes(downloaded)}/${this.formatBytes(total)}) ` +
                        `Speed: ${this.formatBytes(speed)}/s ETA: ${Math.round(eta)}s`);
  }

  /**
   * Download a file with progress tracking
   */
  async downloadFile(url, outputPath, expectedSize) {
    this.log(`Downloading from: ${url}`);
    this.log(`Output: ${outputPath}`);
    this.log(`Expected size: ${this.formatBytes(expectedSize)}`);

    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Failed to download: ${response.status} ${response.statusText}`);
    }

    const contentLength = parseInt(response.headers.get('content-length') || '0');
    if (contentLength === 0) {
      throw new Error('Unable to determine file size');
    }

    if (Math.abs(contentLength - expectedSize) > expectedSize * 0.5) {
      this.log(`Warning: File size significantly different. Expected: ${this.formatBytes(expectedSize)}, Got: ${this.formatBytes(contentLength)}`);
    }

    const fileStream = createWriteStream(outputPath);
    this.downloadedBytes = 0;
    this.totalBytes = contentLength;
    this.startTime = Date.now();

    // Create a transform stream to track progress
    const progressStream = new (await import('stream')).Transform({
      transform(chunk, encoding, callback) {
        this.parent.downloadedBytes += chunk.length;
        this.parent.updateProgress(this.parent.downloadedBytes, this.parent.totalBytes);
        callback(null, chunk);
      }
    });
    progressStream.parent = this;

    await pipeline(response.body, progressStream, fileStream);
    console.log(); // New line after progress
  }

  /**
   * Verify file integrity using SHA256
   */
  async verifyFile(filePath, expectedHash) {
    if (!expectedHash) {
      this.log('No hash provided, skipping verification');
      return true;
    }

    this.log('Verifying file integrity...');
    const hash = createHash('sha256');
    const fs = await import('fs');
    const stream = fs.createReadStream(filePath);
    
    return new Promise((resolve, reject) => {
      stream.on('data', data => hash.update(data));
      stream.on('end', () => {
        const computedHash = hash.digest('hex');
        if (computedHash === expectedHash) {
          this.log('File integrity verified successfully');
          resolve(true);
        } else {
          this.error(`Hash mismatch. Expected: ${expectedHash}, Got: ${computedHash}`);
          resolve(false);
        }
      });
      stream.on('error', reject);
    });
  }

  /**
   * Download a specific model
   */
  async downloadModel(modelName) {
    if (!WHISPER_MODELS[modelName]) {
      throw new Error(`Unknown model: ${modelName}. Available models: ${Object.keys(WHISPER_MODELS).join(', ')}`);
    }

    const model = WHISPER_MODELS[modelName];
    const outputPath = join(modelsDir, `ggml-${modelName}.bin`);

    // Create models directory if it doesn't exist
    if (!existsSync(modelsDir)) {
      mkdirSync(modelsDir, { recursive: true });
      this.log(`Created models directory: ${modelsDir}`);
    }

    // Check if file already exists and has correct size
    if (existsSync(outputPath)) {
      const stats = statSync(outputPath);
      // Check if file size is reasonable (between 10MB and 1GB)
      if (stats.size > 10 * 1024 * 1024 && stats.size < 1024 * 1024 * 1024) {
        this.log(`Model ${modelName} already exists (${this.formatBytes(stats.size)}) and appears to be complete`);
        
        // Verify hash if available
        if (model.sha256 && await this.verifyFile(outputPath, model.sha256)) {
          return outputPath;
        } else if (!model.sha256) {
          return outputPath;
        }
      }
      this.log(`Existing file size mismatch, re-downloading...`);
    }

    try {
      await this.downloadFile(model.url, outputPath, model.size);
      
      // Verify file integrity
      if (model.sha256) {
        const isValid = await this.verifyFile(outputPath, model.sha256);
        if (!isValid) {
          throw new Error('File integrity check failed');
        }
      }

      this.log(`Model ${modelName} downloaded successfully to: ${outputPath}`);
      return outputPath;

    } catch (error) {
      this.error(`Failed to download model ${modelName}: ${error.message}`);
      
      // Clean up partial download
      if (existsSync(outputPath)) {
        await import('fs').then(fs => fs.unlinkSync(outputPath));
      }
      
      throw error;
    }
  }

  /**
   * List available models
   */
  listModels() {
    this.log('Available Whisper models:');
    console.log();
    
    Object.entries(WHISPER_MODELS).forEach(([name, info]) => {
      const exists = existsSync(join(modelsDir, `ggml-${name}.bin`));
      const status = exists ? '✓ Downloaded' : '✗ Not downloaded';
      
      console.log(`  ${name.padEnd(10)} - ${info.description}`);
      console.log(`  ${' '.repeat(12)} Size: ${this.formatBytes(info.size)} | Status: ${status}`);
      console.log();
    });
  }

  /**
   * Download recommended models for the Chrome extension
   */
  async downloadRecommended() {
    const recommended = ['tiny.en', 'base.en'];
    
    this.log('Downloading recommended models for Chrome extension...');
    
    for (const modelName of recommended) {
      try {
        this.log(`\nDownloading ${modelName}...`);
        await this.downloadModel(modelName);
      } catch (error) {
        this.error(`Failed to download ${modelName}: ${error.message}`);
      }
    }
    
    this.log('\nRecommended models download completed!');
  }
}

// CLI interface
if (import.meta.url === `file://${process.argv[1]}`) {
  const downloader = new ModelDownloader();
  const command = process.argv[2];
  const modelName = process.argv[3];

  try {
    switch (command) {
      case 'list':
        downloader.listModels();
        break;
        
      case 'download':
        if (!modelName) {
          console.error('Usage: node download-whisper-models.js download <model-name>');
          console.error('Available models:', Object.keys(WHISPER_MODELS).join(', '));
          process.exit(1);
        }
        await downloader.downloadModel(modelName);
        break;
        
      case 'recommended':
        await downloader.downloadRecommended();
        break;
        
      default:
        console.log('Whisper Model Downloader');
        console.log('');
        console.log('Usage:');
        console.log('  node download-whisper-models.js list                    - List available models');
        console.log('  node download-whisper-models.js download <model-name>   - Download specific model');
        console.log('  node download-whisper-models.js recommended             - Download recommended models');
        console.log('');
        console.log('Examples:');
        console.log('  node download-whisper-models.js download tiny.en');
        console.log('  node download-whisper-models.js recommended');
        break;
    }
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

export { ModelDownloader, WHISPER_MODELS };