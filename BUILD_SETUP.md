# Build Setup Guide for Offline Voice Notetaker React App

This guide explains how to set up the build environment and compile the necessary WASM components for the Offline Voice Notetaker React application.

## Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- Git
- Bash shell (for running setup scripts)
- At least 2GB of free disk space

## Quick Setup

For the fastest setup, run:

```bash
npm run setup
```

This will install dependencies and set up the Whisper.cpp repository.

## Step-by-Step Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Set up Emscripten (for WASM compilation)

```bash
npm run emscripten:setup
```

This script will:
- Download and install Emscripten SDK to `~/emsdk`
- Configure the build environment
- Verify the installation

**Note**: After installation, you may need to activate Emscripten in your shell:

```bash
source ~/emsdk/emsdk_env.sh
```

### 3. Set up Whisper.cpp Repository

```bash
npm run whisper:setup
```

This will:
- Clone the official whisper.cpp repository
- Set up the source files for WASM compilation
- Create necessary wrapper files

### 4. Build WASM Files

Choose one of the build methods:

#### Option A: Shell Script (Recommended)
```bash
npm run build:wasm
```

#### Option B: JavaScript Builder
```bash
npm run wasm:build
```

The build process will:
- Compile whisper.cpp to WebAssembly
- Generate optimized WASM and JavaScript files
- Place files in `public/wasm/` directory
- Create CSP-compliant loader files

### 5. Download Whisper Models

```bash
# Download recommended models (tiny.en, base.en)
npm run models:download

# Or download a specific model
node scripts/download-whisper-models.js download tiny.en

# List all available models
npm run models:list
```

Models will be downloaded to `public/models/` directory.

## Directory Structure After Setup

```
notetaker-react/
├── public/
│   ├── models/                 # Whisper model files
│   │   ├── ggml-tiny.en.bin
│   │   └── ggml-base.en.bin
│   ├── wasm/                   # Compiled WASM files
│   │   ├── whisper.js
│   │   ├── whisper.wasm
│   │   └── whisper-loader.js
│   ├── manifest.json           # PWA manifest
│   ├── favicon.ico             # App icon
│   └── apple-touch-icon.png    # iOS icon
├── src/
│   └── wasm/
│       ├── whisper.cpp/        # Whisper.cpp repository
│       └── whisper-wasm.cpp    # Custom wrapper
└── scripts/                    # Build scripts
    ├── build-whisper-wasm.sh
    ├── build-whisper-wasm.js
    ├── download-whisper-models.js
    ├── setup-emscripten.sh
    └── setup-whisper.sh
```

## Available Scripts

### Setup Scripts
- `npm run setup` - Full setup (install + whisper setup)
- `npm run emscripten:setup` - Install Emscripten SDK
- `npm run whisper:setup` - Setup whisper.cpp repository

### Build Scripts
- `npm run build:wasm` - Build WASM files using shell script
- `npm run wasm:build` - Build WASM files using JS builder
- `npm run build` - Build the React app
- `npm run dev` - Start development server

### Model Management
- `npm run models:download` - Download recommended models
- `npm run models:list` - List available models

## Troubleshooting

### Emscripten Issues

If Emscripten fails to install:
1. Check that you have Git installed
2. Ensure you have internet connectivity
3. Try running `source ~/emsdk/emsdk_env.sh` manually

### WASM Build Issues

If WASM compilation fails:
1. Verify Emscripten is activated: `emcc --version`
2. Check that whisper.cpp is set up: `ls src/wasm/whisper.cpp`
3. Ensure you have enough disk space (compilation needs ~1GB temp space)

### Model Download Issues

If model downloads fail:
1. Check internet connectivity
2. Verify the `public/models/` directory exists
3. Try downloading individual models manually

### Common Error Solutions

**Error: `emcc: command not found`**
```bash
source ~/emsdk/emsdk_env.sh
```

**Error: `whisper.cpp not found`**
```bash
npm run whisper:setup
```

**Error: `Permission denied` on scripts**
```bash
chmod +x scripts/*.sh
```

## Development Workflow

1. **Initial Setup** (once):
   ```bash
   npm run setup
   npm run emscripten:setup
   ```

2. **Build WASM** (when whisper.cpp changes):
   ```bash
   npm run build:wasm
   ```

3. **Download Models** (as needed):
   ```bash
   npm run models:download
   ```

4. **Start Development**:
   ```bash
   npm run dev
   ```

## Production Build

For production deployment:

1. Complete all setup steps
2. Build WASM files:
   ```bash
   npm run build:wasm
   ```
3. Download required models:
   ```bash
   npm run models:download
   ```
4. Build the app:
   ```bash
   npm run build
   ```

The `dist/` directory will contain the complete production build with all necessary files.

## File Sizes

Expect the following file sizes:
- **whisper.wasm**: ~8-15MB (optimized)
- **whisper.js**: ~500KB-1MB
- **ggml-tiny.en.bin**: ~39MB
- **ggml-base.en.bin**: ~142MB

Total download size for users: ~50-160MB depending on selected models.

## Browser Compatibility

The WASM build targets:
- Chrome >= 116
- Firefox >= 119  
- Safari >= 16

Features required:
- WebAssembly
- SharedArrayBuffer (optional, for performance)
- Web Audio API
- Service Workers (for PWA functionality)