#!/usr/bin/env node

/**
 * Setup Verification Script
 * Checks if all required components are properly set up
 */

import { existsSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

class SetupVerifier {
  constructor() {
    this.errors = [];
    this.warnings = [];
    this.passed = 0;
    this.total = 0;
  }

  log(message, type = 'info') {
    const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };
    console.log(`${icons[type] || 'ℹ️'} ${message}`);
  }

  check(description, condition, isRequired = true) {
    this.total++;
    
    if (condition) {
      this.log(`${description}`, 'success');
      this.passed++;
    } else {
      const level = isRequired ? 'error' : 'warning';
      this.log(`${description}`, level);
      
      if (isRequired) {
        this.errors.push(description);
      } else {
        this.warnings.push(description);
      }
    }
  }

  checkFileExists(description, filePath, isRequired = true) {
    this.check(description, existsSync(filePath), isRequired);
  }

  checkFileSize(description, filePath, minSize, isRequired = true) {
    if (existsSync(filePath)) {
      const stats = statSync(filePath);
      this.check(description, stats.size >= minSize, isRequired);
    } else {
      this.check(description, false, isRequired);
    }
  }

  checkCommand(description, command, isRequired = true) {
    try {
      execSync(command, { stdio: 'ignore' });
      this.check(description, true, isRequired);
    } catch (error) {
      this.check(description, false, isRequired);
    }
  }

  async verify() {
    console.log('🔍 Verifying React App Setup for Offline Voice Notetaker');
    console.log('=' .repeat(60));

    // Directory structure
    console.log('\n📁 Directory Structure:');
    this.checkFileExists('Public directory exists', join(projectRoot, 'public'));
    this.checkFileExists('Models directory exists', join(projectRoot, 'public', 'models'));
    this.checkFileExists('WASM directory exists', join(projectRoot, 'public', 'wasm'));
    this.checkFileExists('Scripts directory exists', join(projectRoot, 'scripts'));

    // Essential files
    console.log('\n📄 Essential Files:');
    this.checkFileExists('PWA manifest exists', join(projectRoot, 'public', 'manifest.json'));
    this.checkFileExists('Favicon placeholder exists', join(projectRoot, 'public', 'favicon.ico'));
    this.checkFileExists('Apple touch icon placeholder exists', join(projectRoot, 'public', 'apple-touch-icon.png'));

    // Build scripts
    console.log('\n🔧 Build Scripts:');
    this.checkFileExists('Whisper WASM shell script exists', join(projectRoot, 'scripts', 'build-whisper-wasm.sh'));
    this.checkFileExists('Whisper WASM JS script exists', join(projectRoot, 'scripts', 'build-whisper-wasm.js'));
    this.checkFileExists('Model download script exists', join(projectRoot, 'scripts', 'download-whisper-models.js'));
    this.checkFileExists('Emscripten setup script exists', join(projectRoot, 'scripts', 'setup-emscripten.sh'));
    this.checkFileExists('Whisper setup script exists', join(projectRoot, 'scripts', 'setup-whisper.sh'));

    // Optional components (not required for basic setup)
    console.log('\n🔍 Optional Components:');
    this.checkFileExists('Whisper.cpp repository cloned', join(projectRoot, 'src', 'wasm', 'whisper.cpp'), false);
    this.checkFileExists('WASM files compiled', join(projectRoot, 'public', 'wasm', 'whisper.wasm'), false);
    this.checkFileExists('WASM JS loader exists', join(projectRoot, 'public', 'wasm', 'whisper.js'), false);
    
    // Check for downloaded models
    const modelFiles = [
      'ggml-tiny.en.bin',
      'ggml-base.en.bin',
      'ggml-small.en.bin'
    ];
    
    let modelsFound = false;
    for (const modelFile of modelFiles) {
      const modelPath = join(projectRoot, 'public', 'models', modelFile);
      if (existsSync(modelPath)) {
        const stats = statSync(modelPath);
        this.log(`Model found: ${modelFile} (${(stats.size / 1024 / 1024).toFixed(1)}MB)`, 'success');
        modelsFound = true;
      }
    }
    
    if (!modelsFound) {
      this.log('No Whisper models found - run "npm run models:download"', 'warning');
      this.warnings.push('No models downloaded');
    }

    // System dependencies
    console.log('\n🌐 System Dependencies:');
    this.checkCommand('Node.js available', 'node --version');
    this.checkCommand('npm available', 'npm --version');
    this.checkCommand('Git available', 'git --version');
    this.checkCommand('Emscripten available', 'emcc --version', false);

    // Package.json scripts
    console.log('\n📦 NPM Scripts Check:');
    try {
      const { readFileSync } = await import('fs');
      const packageJson = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'));
      const requiredScripts = [
        'setup',
        'emscripten:setup', 
        'whisper:setup',
        'build:wasm',
        'models:download',
        'dev',
        'build'
      ];

      for (const script of requiredScripts) {
        this.check(`Script "${script}" defined`, !!packageJson.scripts[script]);
      }
    } catch (error) {
      this.check('package.json is readable', false);
    }

    // Summary
    console.log('\n' + '=' .repeat(60));
    console.log('📊 Setup Verification Summary:');
    console.log(`   ✅ Passed: ${this.passed}/${this.total} checks`);
    
    if (this.warnings.length > 0) {
      console.log(`   ⚠️  Warnings: ${this.warnings.length}`);
      this.warnings.forEach(warning => console.log(`      • ${warning}`));
    }
    
    if (this.errors.length > 0) {
      console.log(`   ❌ Errors: ${this.errors.length}`);
      this.errors.forEach(error => console.log(`      • ${error}`));
      console.log('\n🚨 Setup is incomplete. Please resolve the errors above.');
      return false;
    } else {
      console.log('\n🎉 Basic setup is complete!');
      
      if (this.warnings.length > 0) {
        console.log('\n🎯 Next steps to complete full setup:');
        console.log('   1. Install Emscripten: npm run emscripten:setup');
        console.log('   2. Setup Whisper.cpp: npm run whisper:setup');
        console.log('   3. Build WASM files: npm run build:wasm');
        console.log('   4. Download models: npm run models:download');
        console.log('   5. Start development: npm run dev');
      } else {
        console.log('   Ready for development! Run "npm run dev" to start.');
      }
      
      return true;
    }
  }
}

// Run verification if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const verifier = new SetupVerifier();
  verifier.verify().then(success => {
    process.exit(success ? 0 : 1);
  });
}

export { SetupVerifier };