import fs from 'fs';
import path from 'path';

/**
 * Custom Vite plugin to properly handle WASM files with proper headers
 */
export function wasmContentTypePlugin() {
  return {
    name: 'wasm-content-type',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        // Handle WASM files
        if (req.url?.endsWith('.wasm')) {
          const filePath = path.join(process.cwd(), 'public', req.url);
          
          if (fs.existsSync(filePath)) {
            res.setHeader('Content-Type', 'application/wasm');
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Cache-Control', 'public, max-age=31536000');
            
            const fileBuffer = fs.readFileSync(filePath);
            res.end(fileBuffer);
            return;
          }
        }
        
        // Handle JS files in wasm directory with proper headers
        if (req.url?.startsWith('/wasm/') && req.url?.endsWith('.js')) {
          const filePath = path.join(process.cwd(), 'public', req.url);
          
          if (fs.existsSync(filePath)) {
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
            res.setHeader('Access-Control-Allow-Origin', '*');
            
            const fileBuffer = fs.readFileSync(filePath);
            res.end(fileBuffer);
            return;
          }
        }
        
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        // Handle WASM files
        if (req.url?.endsWith('.wasm')) {
          const filePath = path.join(process.cwd(), 'dist', req.url);
          
          if (fs.existsSync(filePath)) {
            res.setHeader('Content-Type', 'application/wasm');
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
            res.setHeader('Cache-Control', 'public, max-age=31536000');
            
            const fileBuffer = fs.readFileSync(filePath);
            res.end(fileBuffer);
            return;
          }
        }
        
        // Handle JS files in wasm directory
        if (req.url?.startsWith('/wasm/') && req.url?.endsWith('.js')) {
          const filePath = path.join(process.cwd(), 'dist', req.url);
          
          if (fs.existsSync(filePath)) {
            res.setHeader('Content-Type', 'application/javascript');
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
            
            const fileBuffer = fs.readFileSync(filePath);
            res.end(fileBuffer);
            return;
          }
        }
        
        next();
      });
    }
  };
}