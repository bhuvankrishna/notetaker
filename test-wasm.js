/**
 * Simple WASM Loading Test
 * This script tests if the WASM files can be loaded without timeout issues
 */

async function testWASMLoading() {
  console.log('Starting WASM loading test...');
  
  try {
    // Test 1: Check if WASM files are accessible
    console.log('Test 1: Checking WASM file accessibility...');
    
    const wasmFiles = [
      '/wasm/whisper.js',
      '/wasm/whisper.wasm',
      '/wasm/whisper-config.js'
    ];
    
    for (const file of wasmFiles) {
      try {
        const response = await fetch(file, { method: 'HEAD' });
        console.log(`✓ ${file}: ${response.status} ${response.statusText}`);
      } catch (error) {
        console.error(`✗ ${file}: ${error.message}`);
      }
    }
    
    // Test 2: Try loading the config
    console.log('\nTest 2: Loading WASM configuration...');
    
    const script = document.createElement('script');
    script.src = '/wasm/whisper-config.js';
    
    await new Promise((resolve, reject) => {
      script.onload = () => {
        console.log('✓ Config loaded successfully');
        resolve();
      };
      script.onerror = (error) => {
        console.error('✗ Config failed to load:', error);
        reject(error);
      };
      document.head.appendChild(script);
    });
    
    // Test 3: Check if Module is configured
    console.log('\nTest 3: Checking Module configuration...');
    
    if (window.Module) {
      console.log('✓ Module object exists');
      console.log('  - _configured:', window.Module._configured);
      console.log('  - _ready:', window.Module._ready);
      console.log('  - locateFile:', typeof window.Module.locateFile);
    } else {
      console.log('✗ Module object not found');
    }
    
    console.log('\nWASM test completed successfully!');
    
  } catch (error) {
    console.error('WASM test failed:', error);
  }
}

// Run the test when the page loads
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', testWASMLoading);
} else {
  testWASMLoading();
}