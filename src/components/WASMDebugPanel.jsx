/**
 * WASM Debug Panel
 * Comprehensive debugging interface for WASM loading issues
 */

import React, { useState, useEffect, useRef } from 'react';

const WASMDebugPanel = ({ transcriptionEngine, isVisible }) => {
  const [debugLogs, setDebugLogs] = useState([]);
  const [wasmStatus, setWasmStatus] = useState('unknown');
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [strategies, setStrategies] = useState({});
  const [fileCheck, setFileCheck] = useState({});
  const [expanded, setExpanded] = useState(false);
  const logsRef = useRef(null);

  const addLog = (level, message, data = null) => {
    const timestamp = new Date().toLocaleTimeString();
    const logEntry = {
      id: Date.now() + Math.random(),
      timestamp,
      level,
      message,
      data,
    };
    
    setDebugLogs(prev => [...prev.slice(-99), logEntry]); // Keep last 100 logs
    
    // Auto-scroll to bottom
    setTimeout(() => {
      if (logsRef.current) {
        logsRef.current.scrollTop = logsRef.current.scrollHeight;
      }
    }, 100);
  };

  const checkWASMFiles = async () => {
    addLog('info', 'Checking WASM file accessibility...');
    
    const files = [
      { path: '/wasm/whisper.js', name: 'JavaScript Module' },
      { path: '/wasm/whisper.wasm', name: 'WASM Binary' },
      { path: '/wasm/whisper-config.js', name: 'Configuration' },
    ];

    const results = {};
    
    for (const file of files) {
      try {
        const startTime = performance.now();
        const response = await fetch(file.path, { method: 'HEAD' });
        const loadTime = performance.now() - startTime;
        
        const size = response.headers.get('content-length');
        const contentType = response.headers.get('content-type');
        
        results[file.name] = {
          status: response.status,
          ok: response.ok,
          size: size ? parseInt(size) : null,
          contentType,
          loadTime: Math.round(loadTime)
        };
        
        addLog('info', `✓ ${file.name}: ${response.status} (${loadTime.toFixed(0)}ms)`, {
          size: size ? `${Math.round(size/1024)}KB` : 'unknown',
          type: contentType
        });
        
      } catch (error) {
        results[file.name] = {
          status: 'error',
          error: error.message
        };
        
        addLog('error', `✗ ${file.name}: ${error.message}`);
      }
    }
    
    setFileCheck(results);
  };

  const testWASMLoading = async () => {
    addLog('info', 'Testing WASM loading with timeout monitoring...');
    setWasmStatus('testing');
    
    try {
      // Check if we have access to the robust wrapper
      if (!transcriptionEngine?.whisperWrapper?.stats) {
        addLog('warn', 'WhisperWrapperRobust not available, using basic test');
        await basicWASMTest();
        return;
      }

      const wrapper = transcriptionEngine.whisperWrapper;
      
      // Set up progress monitoring
      let progressInterval;
      wrapper.onDebug = (message, data) => {
        addLog('debug', message, data);
        
        // Update progress based on loading stages
        if (message.includes('strategy')) setLoadingProgress(20);
        if (message.includes('Verifying')) setLoadingProgress(40);
        if (message.includes('Configuring')) setLoadingProgress(60);
        if (message.includes('Loading')) setLoadingProgress(80);
        if (message.includes('ready')) setLoadingProgress(100);
      };

      // Try initialization
      const modelPath = '/models/ggml-tiny.en.bin';
      
      try {
        await wrapper.initialize(modelPath);
        setWasmStatus('success');
        addLog('success', 'WASM loading successful!');
        
        const stats = wrapper.getStats();
        setStrategies(stats);
        addLog('info', 'Loading statistics', stats);
        
      } catch (error) {
        setWasmStatus('failed');
        addLog('error', `WASM loading failed: ${error.message}`);
        
        const stats = wrapper.getStats();
        setStrategies(stats);
      }
      
    } catch (error) {
      setWasmStatus('error');
      addLog('error', `Test error: ${error.message}`);
    }
  };

  const basicWASMTest = async () => {
    try {
      // Basic module configuration test
      if (typeof window !== 'undefined') {
        addLog('info', 'Testing basic module configuration...');
        
        // Check if Module exists
        if (window.Module) {
          addLog('info', 'Module object exists', {
            ready: window.Module._ready,
            configured: window.Module._configured,
            error: window.Module._error
          });
        } else {
          addLog('warn', 'No Module object found');
        }
        
        // Try basic script loading
        const script = document.createElement('script');
        script.src = '/wasm/whisper-config.js';
        
        const loadPromise = new Promise((resolve, reject) => {
          script.onload = resolve;
          script.onerror = reject;
          setTimeout(() => reject(new Error('Config load timeout')), 5000);
        });
        
        await loadPromise;
        addLog('success', 'Config script loaded');
        
        setWasmStatus('partial');
        
      } else {
        addLog('error', 'Window object not available');
        setWasmStatus('error');
      }
      
    } catch (error) {
      addLog('error', `Basic test failed: ${error.message}`);
      setWasmStatus('failed');
    }
  };

  const clearLogs = () => {
    setDebugLogs([]);
  };

  const getBrowserInfo = () => {
    const info = {
      userAgent: navigator.userAgent,
      hardwareConcurrency: navigator.hardwareConcurrency,
      webAssembly: typeof WebAssembly !== 'undefined',
      sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
      crossOriginIsolated: window.crossOriginIsolated,
      memory: navigator.deviceMemory || 'unknown'
    };
    
    addLog('info', 'Browser capabilities', info);
    return info;
  };

  const analyzeWASMModule = async () => {
    addLog('info', 'Analyzing WASM module structure...');
    
    try {
      if (typeof window !== 'undefined' && window.Module) {
        const module = window.Module;
        
        const analysis = {
          moduleExists: true,
          ready: module._ready || false,
          runtimeInitialized: module._runtimeReady || false,
          keys: Object.keys(module).length,
          hasAsm: !!module.asm,
          asmKeys: module.asm ? Object.keys(module.asm).length : 0
        };
        
        // Check for memory heaps
        const heaps = ['HEAP8', 'HEAPU8', 'HEAP32', 'HEAPF32'];
        const availableHeaps = heaps.filter(heap => module[heap] && module[heap].buffer);
        analysis.heaps = availableHeaps;
        
        // Check for common functions
        const commonFunctions = ['_malloc', '_free', 'UTF8ToString', 'ccall', 'cwrap'];
        const availableFunctions = commonFunctions.filter(func => typeof module[func] === 'function');
        analysis.functions = availableFunctions;
        
        // Check ASM exports for function patterns
        if (module.asm) {
          const asmKeys = Object.keys(module.asm);
          analysis.asmExports = {
            total: asmKeys.length,
            sample: asmKeys.slice(0, 20),
            possibleMalloc: asmKeys.filter(key => key.includes('malloc') || key === 'U' || key === 'V'),
            possibleFree: asmKeys.filter(key => key.includes('free') || key === 'W' || key === 'X'),
            singleLetters: asmKeys.filter(key => key.length === 1).length
          };
        }
        
        addLog('info', 'WASM module analysis complete', analysis);
        
        return analysis;
        
      } else {
        addLog('warn', 'No global Module object found');
        return { moduleExists: false };
      }
      
    } catch (error) {
      addLog('error', `Module analysis failed: ${error.message}`);
      return { error: error.message };
    }
  };

  const exportDebugInfo = () => {
    const debugData = {
      timestamp: new Date().toISOString(),
      browser: getBrowserInfo(),
      wasmStatus,
      fileCheck,
      strategies,
      logs: debugLogs,
      loadingProgress
    };
    
    const blob = new Blob([JSON.stringify(debugData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wasm-debug-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <div className={`bg-gray-900 text-white rounded-lg shadow-xl transition-all duration-300 ${
        expanded ? 'w-96 h-96' : 'w-64 h-12'
      }`}>
        {/* Header */}
        <div 
          className="flex items-center justify-between p-3 cursor-pointer bg-gray-800 rounded-t-lg"
          onClick={() => setExpanded(!expanded)}
        >
          <div className="flex items-center space-x-2">
            <div className={`w-3 h-3 rounded-full ${
              wasmStatus === 'success' ? 'bg-green-500' :
              wasmStatus === 'testing' ? 'bg-yellow-500 animate-pulse' :
              wasmStatus === 'failed' || wasmStatus === 'error' ? 'bg-red-500' :
              'bg-gray-500'
            }`}></div>
            <span className="text-sm font-medium">WASM Debug</span>
          </div>
          <svg 
            className={`w-4 h-4 transform transition-transform ${expanded ? 'rotate-180' : ''}`}
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        {/* Expanded Content */}
        {expanded && (
          <div className="flex flex-col h-80">
            {/* Controls */}
            <div className="p-3 bg-gray-800 border-b border-gray-700">
              <div className="flex space-x-2 mb-2">
                <button
                  onClick={checkWASMFiles}
                  className="px-2 py-1 bg-blue-600 hover:bg-blue-700 rounded text-xs"
                >
                  Check Files
                </button>
                <button
                  onClick={testWASMLoading}
                  className="px-2 py-1 bg-green-600 hover:bg-green-700 rounded text-xs"
                  disabled={wasmStatus === 'testing'}
                >
                  Test Load
                </button>
                <button
                  onClick={getBrowserInfo}
                  className="px-2 py-1 bg-purple-600 hover:bg-purple-700 rounded text-xs"
                >
                  Browser
                </button>
                <button
                  onClick={analyzeWASMModule}
                  className="px-2 py-1 bg-orange-600 hover:bg-orange-700 rounded text-xs"
                >
                  Analyze
                </button>
              </div>
              
              <div className="flex space-x-2">
                <button
                  onClick={clearLogs}
                  className="px-2 py-1 bg-gray-600 hover:bg-gray-700 rounded text-xs"
                >
                  Clear
                </button>
                <button
                  onClick={exportDebugInfo}
                  className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 rounded text-xs"
                >
                  Export
                </button>
              </div>
              
              {/* Progress Bar */}
              {wasmStatus === 'testing' && (
                <div className="mt-2">
                  <div className="w-full bg-gray-700 rounded-full h-1">
                    <div 
                      className="bg-blue-600 h-1 rounded-full transition-all duration-300"
                      style={{ width: `${loadingProgress}%` }}
                    ></div>
                  </div>
                </div>
              )}
            </div>

            {/* Logs */}
            <div 
              ref={logsRef}
              className="flex-1 overflow-y-auto p-2 bg-black font-mono text-xs"
            >
              {debugLogs.map(log => (
                <div 
                  key={log.id} 
                  className={`mb-1 ${
                    log.level === 'error' ? 'text-red-400' :
                    log.level === 'warn' ? 'text-yellow-400' :
                    log.level === 'success' ? 'text-green-400' :
                    log.level === 'debug' ? 'text-gray-400' :
                    'text-white'
                  }`}
                >
                  <span className="text-gray-500">[{log.timestamp}]</span> {log.message}
                  {log.data && (
                    <div className="text-gray-300 ml-4 whitespace-pre-wrap">
                      {typeof log.data === 'object' ? JSON.stringify(log.data, null, 1) : log.data}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WASMDebugPanel;