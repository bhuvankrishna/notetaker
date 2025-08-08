/**
 * WASM Diagnostics Utility
 * Quick startup tests to identify common WASM loading issues
 */

export class WASMDiagnostics {
  static async runStartupDiagnostics() {
    const results = {
      timestamp: new Date().toISOString(),
      browser: this.getBrowserInfo(),
      environment: this.getEnvironmentInfo(),
      fileAccess: await this.testFileAccess(),
      security: this.checkSecurityRequirements(),
      memory: this.getMemoryInfo(),
      recommendations: []
    };

    results.recommendations = this.generateRecommendations(results);
    return results;
  }

  static getBrowserInfo() {
    const ua = navigator.userAgent;
    return {
      userAgent: ua,
      browser: this.detectBrowser(ua),
      version: this.getBrowserVersion(ua),
      hardwareConcurrency: navigator.hardwareConcurrency || 1,
      deviceMemory: navigator.deviceMemory || 'unknown',
      platform: navigator.platform,
      language: navigator.language
    };
  }

  static detectBrowser(ua) {
    if (ua.includes('Chrome/')) return 'Chrome';
    if (ua.includes('Firefox/')) return 'Firefox';
    if (ua.includes('Safari/') && !ua.includes('Chrome/')) return 'Safari';
    if (ua.includes('Edge/')) return 'Edge';
    return 'Unknown';
  }

  static getBrowserVersion(ua) {
    const match = ua.match(/(?:Chrome|Firefox|Safari|Edge)\/(\d+)/);
    return match ? parseInt(match[1]) : 0;
  }

  static getEnvironmentInfo() {
    return {
      webAssembly: typeof WebAssembly !== 'undefined',
      sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
      crossOriginIsolated: window.crossOriginIsolated || false,
      serviceWorker: 'serviceWorker' in navigator,
      https: location.protocol === 'https:',
      localhost: location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    };
  }

  static async testFileAccess() {
    const files = [
      { path: '/wasm/whisper.js', name: 'JavaScript Module', critical: true },
      { path: '/wasm/whisper.wasm', name: 'WASM Binary', critical: true },
      { path: '/wasm/whisper-config.js', name: 'Configuration', critical: false },
      { path: '/models/ggml-tiny.en.bin', name: 'Tiny Model', critical: false }
    ];

    const results = {};
    let criticalFailures = 0;

    for (const file of files) {
      try {
        const startTime = performance.now();
        const response = await fetch(file.path, { method: 'HEAD' });
        const loadTime = performance.now() - startTime;

        const size = response.headers.get('content-length');
        const contentType = response.headers.get('content-type');

        results[file.name] = {
          path: file.path,
          status: response.status,
          ok: response.ok,
          size: size ? parseInt(size) : null,
          contentType,
          loadTime: Math.round(loadTime),
          critical: file.critical
        };

        if (!response.ok && file.critical) {
          criticalFailures++;
        }

      } catch (error) {
        results[file.name] = {
          path: file.path,
          status: 'error',
          error: error.message,
          critical: file.critical
        };

        if (file.critical) {
          criticalFailures++;
        }
      }
    }

    results._summary = {
      totalFiles: files.length,
      criticalFailures,
      accessibleFiles: Object.values(results).filter(r => r.ok).length
    };

    return results;
  }

  static checkSecurityRequirements() {
    const results = {
      crossOriginIsolated: window.crossOriginIsolated || false,
      sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
      webAssembly: typeof WebAssembly !== 'undefined',
      secureContext: window.isSecureContext || false
    };

    results.score = Object.values(results).filter(Boolean).length;
    results.maxScore = Object.keys(results).length - 1; // Don't count score itself

    return results;
  }

  static getMemoryInfo() {
    const info = {
      deviceMemory: navigator.deviceMemory || 'unknown',
      hardwareConcurrency: navigator.hardwareConcurrency || 1,
      jsHeapSizeLimit: performance.memory?.jsHeapSizeLimit || 'unknown',
      usedJSHeapSize: performance.memory?.usedJSHeapSize || 'unknown'
    };

    if (performance.memory) {
      info.availableMemoryMB = Math.round(
        (performance.memory.jsHeapSizeLimit - performance.memory.usedJSHeapSize) / 1024 / 1024
      );
    }

    return info;
  }

  static generateRecommendations(results) {
    const recommendations = [];

    // File access issues
    if (results.fileAccess._summary.criticalFailures > 0) {
      recommendations.push({
        level: 'critical',
        issue: 'Critical WASM files not accessible',
        solution: 'Check that whisper.js and whisper.wasm files are in the /public/wasm/ directory'
      });
    }

    // Browser compatibility
    if (!results.environment.webAssembly) {
      recommendations.push({
        level: 'critical',
        issue: 'WebAssembly not supported',
        solution: 'Use a modern browser that supports WebAssembly'
      });
    }

    // Security requirements
    if (results.security.score < 3) {
      recommendations.push({
        level: 'warning',
        issue: 'Missing security headers',
        solution: 'Ensure Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy headers are set'
      });
    }

    // Memory constraints
    if (results.memory.deviceMemory && results.memory.deviceMemory < 4) {
      recommendations.push({
        level: 'info',
        issue: 'Low device memory detected',
        solution: 'Consider using the "minimal" loading strategy for better performance'
      });
    }

    // Browser-specific recommendations
    if (results.browser.browser === 'Firefox' && results.browser.version < 100) {
      recommendations.push({
        level: 'warning',
        issue: 'Older Firefox version',
        solution: 'Update Firefox for better WASM support'
      });
    }

    if (results.browser.browser === 'Safari') {
      recommendations.push({
        level: 'info',
        issue: 'Safari WASM limitations',
        solution: 'Safari may have stricter WASM security policies. Try Chrome or Firefox if issues persist.'
      });
    }

    return recommendations;
  }

  static async quickWASMTest() {
    const startTime = performance.now();
    
    try {
      // Try to instantiate a simple WASM module
      const wasmCode = new Uint8Array([
        0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00
      ]);
      
      const module = await WebAssembly.instantiate(wasmCode);
      const loadTime = performance.now() - startTime;
      
      return {
        success: true,
        loadTime: Math.round(loadTime),
        message: 'Basic WASM instantiation successful'
      };
      
    } catch (error) {
      return {
        success: false,
        loadTime: performance.now() - startTime,
        error: error.message,
        message: 'Basic WASM instantiation failed'
      };
    }
  }

  static formatDiagnosticsReport(results) {
    let report = `WASM Diagnostics Report\n`;
    report += `Generated: ${results.timestamp}\n`;
    report += `=================================\n\n`;

    report += `Browser: ${results.browser.browser} ${results.browser.version}\n`;
    report += `Platform: ${results.browser.platform}\n`;
    report += `Memory: ${results.memory.deviceMemory}GB\n`;
    report += `CPU Cores: ${results.browser.hardwareConcurrency}\n\n`;

    report += `Environment:\n`;
    Object.entries(results.environment).forEach(([key, value]) => {
      report += `  ${key}: ${value ? '✓' : '✗'}\n`;
    });

    report += `\nSecurity: ${results.security.score}/${results.security.maxScore}\n`;
    Object.entries(results.security).forEach(([key, value]) => {
      if (key !== 'score' && key !== 'maxScore') {
        report += `  ${key}: ${value ? '✓' : '✗'}\n`;
      }
    });

    report += `\nFile Access:\n`;
    Object.entries(results.fileAccess).forEach(([key, value]) => {
      if (key !== '_summary') {
        const status = value.ok ? '✓' : '✗';
        const size = value.size ? ` (${Math.round(value.size/1024)}KB)` : '';
        report += `  ${status} ${key}: ${value.status}${size}\n`;
      }
    });

    if (results.recommendations.length > 0) {
      report += `\nRecommendations:\n`;
      results.recommendations.forEach((rec, i) => {
        const icon = rec.level === 'critical' ? '🚨' : rec.level === 'warning' ? '⚠️' : 'ℹ️';
        report += `${i + 1}. ${icon} ${rec.issue}\n`;
        report += `   Solution: ${rec.solution}\n\n`;
      });
    }

    return report;
  }
}