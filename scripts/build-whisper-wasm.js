#!/usr/bin/env node

/**
 * Optimized Whisper.cpp WASM Build Script
 * Compiles whisper.cpp with Chrome extension specific optimizations
 */

import { execSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, mkdirSync, copyFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const wasmDir = join(projectRoot, 'src', 'wasm');
const whisperDir = join(wasmDir, 'whisper.cpp');
const emsdk_dir = join(process.env.HOME || process.env.USERPROFILE, 'emsdk');
const outputDir = join(projectRoot, 'public', 'wasm');

class WhisperWasmBuilder {
  constructor() {
    this.sourceFiles = [
      join(wasmDir, 'whisper-wasm.cpp'),
      join(whisperDir, 'src', 'whisper.cpp'),
      join(whisperDir, 'ggml', 'src', 'ggml.c'),
      join(whisperDir, 'ggml', 'src', 'ggml-alloc.c'),
      join(whisperDir, 'ggml', 'src', 'ggml-backend.cpp'),
      join(whisperDir, 'ggml', 'src', 'ggml-backend-reg.cpp'),
      join(whisperDir, 'ggml', 'src', 'ggml-quants.c'),
      join(whisperDir, 'ggml', 'src', 'ggml-threading.cpp'),
      join(whisperDir, 'ggml', 'src', 'ggml-cpu', 'ggml-cpu.cpp'),
    ];
    
    this.includeFlags = [
      `-I${join(whisperDir, 'include')}`,
      `-I${join(whisperDir, 'ggml', 'include')}`,
      `-I${join(whisperDir, 'ggml', 'src')}`,
      `-I${join(whisperDir, 'ggml', 'src', 'ggml-cpu')}`,
      `-I${join(whisperDir, 'src')}`,
    ];
    
    // Chrome extension optimized compilation flags
    this.compileFlags = [
      // Optimization
      '-O3',                                    // Maximum optimization
      '-flto',                                  // Link-time optimization
      '-DNDEBUG',                               // Release mode
      
      // WASM specific
      '-s WASM=1',                              // Output WASM
      '-s MODULARIZE=1',                        // Create a module
      '-s EXPORT_NAME="WhisperWasm"',           // Module name
      '-s ENVIRONMENT="web"',                   // Target web environment
      '-s ALLOW_MEMORY_GROWTH=1',               // Allow memory to grow
      '-s INITIAL_MEMORY=67108864',             // 64MB initial memory
      '-s MAXIMUM_MEMORY=536870912',            // 512MB maximum memory
      '-s STACK_SIZE=1048576',                  // 1MB stack size
      
      // Exported functions and runtime methods
      '-s EXPORTED_RUNTIME_METHODS=["cwrap","ccall","getValue","setValue","UTF8ToString","stringToUTF8","lengthBytesUTF8"]',
      '-s EXPORTED_FUNCTIONS=["_malloc","_free"]',
      
      // Embind for C++ bindings
      '--bind',
      
      // Chrome extension specific flags
      '-s DISABLE_EXCEPTION_CATCHING=0',        // Enable exception handling
      '-s ASSERTIONS=0',                        // Disable assertions for size
      '-s MALLOC="emmalloc"',                   // Use smaller malloc
      '-s FILESYSTEM=0',                        // Disable filesystem
      '-s FETCH=0',                             // Disable fetch API
      
      // Performance optimizations
      '-s BINARYEN_ASYNC_COMPILATION=1',        // Async compilation
      '-s WASM_ASYNC_COMPILATION=1',            // WASM async compilation
      
      // Audio/threading related
      '-s USE_PTHREADS=0',                      // Disable pthreads for Chrome extension compatibility
      '-s PROXY_TO_PTHREAD=0',                  // Disable proxy to pthread
      
      // Chrome extension CSP compatibility
      '-s DYNAMIC_EXECUTION=0',                 // Disable dynamic execution
      '-s TEXTDECODER=2',                       // Use TextDecoder polyfill
      '-s SINGLE_FILE=0',                       // Output separate .wasm file
      
      // Size optimizations  
      '-s AGGRESSIVE_VARIABLE_ELIMINATION=1',   // Aggressive variable elimination
      '-s ELIMINATE_DUPLICATE_FUNCTIONS=1',     // Eliminate duplicate functions
      
      // Feature flags for whisper.cpp
      '-DGGML_USE_CPU_ONLY=1',                  // CPU only mode
      '-DWHISPER_BUILD_WASM=1',                 // WASM build flag
      '-DGGML_STATIC=1',                        // Static linking
      '-DGGML_USE_ACCELERATE=0',                // Disable Accelerate framework
      '-DGGML_USE_OPENBLAS=0',                  // Disable OpenBLAS
      '-DGGML_USE_CUBLAS=0',                    // Disable CUDA
      '-DGGML_USE_METAL=0',                     // Disable Metal
      '-DGGML_USE_AMX=0',                       // Disable AMX
      '-DGGML_USE_VULKAN=0',                    // Disable Vulkan
      '-DGGML_USE_SYCL=0',                      // Disable SYCL
      '-DGGML_USE_KOMPUTE=0',                   // Disable Kompute
      '-DGGML_USE_RPC=0',                       // Disable RPC
      
      // Threading configuration
      '-DGGML_MAX_NODES=8192',                  // Max computation nodes
      '-DGGML_MAX_PARAMS=2048',                 // Max parameters
      
      // Audio processing optimizations
      '-DWAV_READER_IMPLEMENTATION',            // WAV reader
      '-DSTB_VORBIS_HEADER_ONLY',              // STB Vorbis header only
      
      // Memory management
      '-s ALLOW_TABLE_GROWTH=1',                // Allow table growth
      '-s LEGACY_VM_SUPPORT=0',                 // No legacy VM support
    ];
  }

  log(message) {
    console.log(`[Whisper WASM Builder] ${message}`);
  }

  error(message) {
    console.error(`[Whisper WASM Builder ERROR] ${message}`);
  }

  getActivateScript() {
    const isWindows = process.platform === 'win32';
    
    if (isWindows) {
      return `call "${join(emsdk_dir, 'emsdk_env.bat')}"`;
    } else {
      return `source "${join(emsdk_dir, 'emsdk_env.sh')}"`;
    }
  }

  checkPrerequisites() {
    this.log('Checking prerequisites...');
    
    // Check if Emscripten is available
    if (!existsSync(emsdk_dir)) {
      throw new Error('Emscripten not found. Run "npm run emscripten:setup" first.');
    }
    
    // Check if whisper.cpp is available
    if (!existsSync(whisperDir)) {
      throw new Error('whisper.cpp not found. Run the setup script first.');
    }
    
    // Check source files
    for (const file of this.sourceFiles) {
      if (!existsSync(file)) {
        throw new Error(`Source file not found: ${file}`);
      }
    }
    
    // Create output directory
    if (!existsSync(outputDir)) {
      mkdirSync(outputDir, { recursive: true });
    }
    
    this.log('Prerequisites check passed');
  }

  async build() {
    try {
      this.log('Starting Whisper WASM build using CMake...');
      
      this.checkPrerequisites();
      
      const activateScript = this.getActivateScript();
      const buildDir = join(whisperDir, 'build-wasm');
      
      // Clean and create build directory
      if (existsSync(buildDir)) {
        execSync(`rm -rf "${buildDir}"`, { cwd: projectRoot });
      }
      mkdirSync(buildDir, { recursive: true });
      
      this.log('Configuring CMake build...');
      
      const cmakeConfigureCommand = [
        activateScript,
        '&&',
        'emcmake',
        'cmake',
        '..',
        '-DCMAKE_BUILD_TYPE=Release',
        '-DWHISPER_WASM=1',
        '-DWHISPER_WASM_SINGLE_FILE=0',
        '-DBUILD_SHARED_LIBS=OFF',
        '-DGGML_STATIC=ON'
      ].join(' ');
      
      this.log('CMake configure command:');
      this.log(cmakeConfigureCommand);
      
      execSync(cmakeConfigureCommand, {
        stdio: 'inherit',
        cwd: buildDir,
        maxBuffer: 10 * 1024 * 1024,
      });
      
      this.log('Building with CMake...');
      
      const cmakeBuildCommand = [
        activateScript,
        '&&',
        'emmake',
        'make',
        '-j4',
        'libmain'
      ].join(' ');
      
      this.log('CMake build command:');
      this.log(cmakeBuildCommand);
      
      const startTime = Date.now();
      
      execSync(cmakeBuildCommand, {
        stdio: 'inherit',
        cwd: buildDir,
        maxBuffer: 10 * 1024 * 1024,
      });
      
      const endTime = Date.now();
      const duration = (endTime - startTime) / 1000;
      
      this.log(`Build completed in ${duration.toFixed(1)} seconds`);
      
      // Copy built files to output directory
      const builtDir = join(buildDir, 'bin', 'whisper.wasm');
      if (existsSync(builtDir)) {
        execSync(`cp -r "${builtDir}/"* "${outputDir}/"`, { cwd: projectRoot });
        this.log(`Copied WASM files to: ${outputDir}`);
      } else {
        throw new Error('Built WASM files not found');
      }
      
      // Check output files and report sizes
      this.reportFileStats();
      
      this.log('Whisper WASM build completed successfully!');
      this.log(`Output directory: ${outputDir}`);
      
    } catch (error) {
      this.error(`Build failed: ${error.message}`);
      process.exit(1);
    }
  }

  reportFileStats() {
    const wasmFile = join(outputDir, 'libmain.wasm');
    const jsFile = join(outputDir, 'libmain.js');
    
    if (existsSync(jsFile) && existsSync(wasmFile)) {
      const jsSize = require('fs').statSync(jsFile).size;
      const wasmSize = require('fs').statSync(wasmFile).size;
      
      this.log(`Generated files:`);
      this.log(`  - libmain.js: ${(jsSize / 1024 / 1024).toFixed(2)} MB`);
      this.log(`  - libmain.wasm: ${(wasmSize / 1024 / 1024).toFixed(2)} MB`);
      this.log(`  - Total size: ${((jsSize + wasmSize) / 1024 / 1024).toFixed(2)} MB`);
    } else {
      this.log('WASM files generated with different names, checking directory...');
      execSync(`ls -la "${outputDir}"`, { stdio: 'inherit' });
    }
  }

  async optimizeWasm() {
    try {
      const wasmFile = join(outputDir, 'whisper.wasm');
      const optimizedFile = join(outputDir, 'whisper.optimized.wasm');
      
      this.log('Running wasm-opt optimization...');
      
      const activateScript = this.getActivateScript();
      const command = [
        activateScript,
        '&&',
        'wasm-opt',
        '-O3',                    // Maximum optimization
        '--enable-bulk-memory',   // Enable bulk memory operations
        '--enable-simd',          // Enable SIMD
        '--enable-nontrapping-float-to-int', // Enable non-trapping float to int
        '--strip-debug',          // Strip debug information
        '--strip-producers',      // Strip producers section
        '--dce',                  // Dead code elimination
        '--duplicate-function-elimination', // Duplicate function elimination
        '--flatten-dce',          // Flatten and eliminate dead code
        '--merge-blocks',         // Merge blocks
        '--optimize-level=3',     // Optimization level 3
        '--converge',             // Run optimizations to convergence
        `"${wasmFile}"`,
        '-o',
        `"${optimizedFile}"`
      ].join(' ');
      
      execSync(command, {
        stdio: 'pipe',
        cwd: projectRoot,
      });
      
      // Replace original with optimized
      const originalSize = require('fs').statSync(wasmFile).size;
      const optimizedSize = require('fs').statSync(optimizedFile).size;
      
      require('fs').renameSync(optimizedFile, wasmFile);
      
      const reduction = ((originalSize - optimizedSize) / originalSize * 100).toFixed(1);
      this.log(`WASM optimization completed: ${reduction}% size reduction`);
      this.log(`  - Original: ${(originalSize / 1024 / 1024).toFixed(2)} MB`);
      this.log(`  - Optimized: ${(optimizedSize / 1024 / 1024).toFixed(2)} MB`);
      
    } catch (error) {
      this.log('wasm-opt not available or optimization failed, using unoptimized build');
    }
  }
}

// Run build if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const builder = new WhisperWasmBuilder();
  builder.build().catch(error => {
    console.error('Build failed:', error);
    process.exit(1);
  });
}

export { WhisperWasmBuilder };