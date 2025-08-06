#!/usr/bin/env node

/**
 * WASM Build Script
 * Compiles C/C++ code to WebAssembly using Emscripten
 */

import { execSync } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');
const emsdk_dir = join(process.env.HOME || process.env.USERPROFILE, 'emsdk');

function getActivateScript() {
  const isWindows = process.platform === 'win32';
  
  if (isWindows) {
    return `call "${join(emsdk_dir, 'emsdk_env.bat')}"`;
  } else {
    return `source "${join(emsdk_dir, 'emsdk_env.sh')}"`;
  }
}

function buildWasm(sourcePath, outputPath, options = {}) {
  console.log(`Building WASM: ${sourcePath} -> ${outputPath}`);
  
  const activateScript = getActivateScript();
  const flags = [
    '-O3',                          // Optimize for size and speed
    '-s WASM=1',                    // Output WASM
    '-s EXPORTED_RUNTIME_METHODS=["cwrap","ccall"]',
    '-s ALLOW_MEMORY_GROWTH=1',     // Allow memory to grow
    '-s MODULARIZE=1',              // Create a module
    '-s EXPORT_NAME="WasmModule"',  // Module name
    '-s ENVIRONMENT="web"',         // Target web environment
    '--bind',                       // Enable embind for C++ bindings
    ...options.flags || []
  ].join(' ');
  
  const command = `${activateScript} && emcc ${sourcePath} -o ${outputPath} ${flags}`;
  
  try {
    execSync(command, {
      stdio: 'inherit',
      cwd: projectRoot
    });
    
    console.log('WASM build completed successfully');
  } catch (error) {
    console.error('WASM build failed:', error.message);
    process.exit(1);
  }
}

// Example usage
if (process.argv.length > 2) {
  const sourcePath = process.argv[2];
  const outputPath = process.argv[3] || sourcePath.replace(/\.(c|cpp)$/, '.js');
  
  buildWasm(sourcePath, outputPath);
}

export { buildWasm };
