# Offline Voice Notetaker - React Web App

A modern React web application for offline voice note-taking with real-time speech recognition using WebAssembly and Whisper.cpp.

## 🚀 Features

- **Offline Speech Recognition** - Powered by Whisper.cpp WebAssembly
- **Real-time Audio Processing** - AudioWorklet-based high-performance pipeline  
- **Privacy-First** - All processing happens locally, no data sent to servers
- **React 18** - Modern React with hooks and context API
- **Responsive Design** - Works on desktop and mobile devices
- **Progressive Web App** - Installable with offline capabilities
- **Multiple Languages** - Support for English, Spanish, French, German
- **Audio Enhancements** - Noise reduction, echo cancellation, auto gain
- **Export Functionality** - Export transcriptions as text, JSON, or CSV

## 🛠️ Technology Stack

- **Frontend**: React 18, Vite, TypeScript
- **Audio Processing**: Web Audio API, AudioWorklet, WebAssembly
- **Speech Recognition**: Whisper.cpp (WASM)
- **State Management**: Zustand, React Query, React Context
- **Storage**: IndexedDB, localStorage
- **Build System**: Vite with custom WASM integration
- **Development**: ESLint, Prettier, TypeScript

## 📋 Prerequisites

- Node.js >= 18.0.0
- npm >= 9.0.0
- Git
- Emscripten SDK (for building WASM - automatic setup available)

## 🔧 Quick Start

### 1. Installation

```bash
# Clone the repository
git clone <repository-url>
cd notetaker-react

# Install dependencies  
npm install
```

### 2. Setup (First Time Only)

```bash
# Setup Emscripten SDK and Whisper.cpp (takes 5-10 minutes)
npm run setup

# Download Whisper models (takes 2-5 minutes)
npm run models:download
```

### 3. Development

```bash
# Start development server
npm run dev

# Open http://localhost:5173 in your browser
```

## 📚 Available Scripts

### Development
- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm run preview` - Preview production build locally
- `npm run lint` - Run ESLint
- `npm run type-check` - Run TypeScript checks

### WASM & Models
- `npm run setup` - Complete first-time setup (Emscripten + WASM + Models)
- `npm run build:wasm` - Build Whisper WASM files
- `npm run models:download` - Download recommended Whisper models
- `npm run models:list` - List available models

### Setup Components (Advanced)
- `npm run emscripten:setup` - Setup Emscripten SDK only
- `npm run whisper:setup` - Setup Whisper.cpp repository only
- `npm run verify` - Verify complete setup

## 🏗️ Project Structure

```
src/
├── components/          # React components
│   ├── MainInterface.jsx       # Main app interface
│   ├── RecordingControls.jsx   # Audio recording controls
│   ├── TranscriptionDisplay.jsx # Transcription results
│   ├── PermissionsHandler.jsx  # Microphone permissions
│   ├── SettingsPanel.jsx       # App settings
│   ├── StatusIndicator.jsx     # System status
│   ├── StatsDisplay.jsx        # Performance statistics
│   └── ErrorBoundary.jsx       # Error handling
├── context/            # React context providers
│   ├── AudioContext.jsx        # Audio capture & processing
│   ├── TranscriptionContext.jsx # Speech recognition
│   └── SettingsContext.jsx     # App configuration
├── services/           # Core business logic
│   ├── AudioManager.js         # Audio pipeline management
│   ├── TranscriptionEngine.js  # Speech-to-text engine
│   ├── wasmService.js          # WASM module loader
│   ├── WhisperWrapper.js       # Whisper.cpp interface
│   └── audio-worklet-processor.js # High-performance audio processing
├── styles/             # CSS styles
└── App.jsx             # Root application component

public/
├── models/             # Whisper model files (.bin)
├── wasm/               # WebAssembly files
├── manifest.json       # PWA manifest
└── index.html          # HTML entry point

scripts/                # Build scripts
├── build-whisper-wasm.sh      # WASM compilation
├── download-whisper-models.js # Model downloader
└── setup-emscripten.sh        # Emscripten installer
```

## 🎙️ Usage Guide

### 1. Grant Microphone Permission
- Click "Grant Microphone Access" when prompted
- Ensure microphone permissions are allowed in your browser

### 2. Configure Settings (Optional)
- Navigate to the **Settings** tab
- Choose your preferred language and model size
- Adjust audio enhancements and processing options

### 3. Start Recording
- Click the large **"Start Recording"** button
- Speak naturally - your words will appear in real-time
- Click **"Stop Recording"** when finished

### 4. Manage Transcriptions
- View all transcriptions in the main interface
- Search/filter transcriptions using the search box
- Export transcriptions as text, JSON, or CSV files
- Copy transcriptions to clipboard

### 5. Monitor Performance
- Check the **Statistics** tab for performance metrics
- View real-time audio levels and processing stats
- Monitor system resource usage

## ⚙️ Configuration

### Audio Settings
- **Language**: Speech recognition language (English, Spanish, French, German)
- **Model Size**: Trade-off between speed and accuracy (Tiny, Base, Small, Medium)
- **Processing Mode**: Fast, Balanced, or Accurate processing
- **Noise Reduction**: Reduce background noise
- **Echo Cancellation**: Cancel audio feedback
- **Auto Gain Control**: Automatic volume adjustment

### Advanced Settings  
- **Voice Activity Detection**: Only process audio when speech detected
- **Streaming Processing**: Real-time chunk processing
- **Latency Optimization**: Minimize processing delays
- **Buffer Settings**: Configure audio chunk sizes and overlap

## 🔧 Troubleshooting

### Common Issues

**Microphone not working:**
- Check browser permissions for microphone access
- Try refreshing the page
- Ensure microphone is not used by other applications

**WASM files not loading:**
- Run `npm run build:wasm` to rebuild WASM files
- Check browser console for loading errors
- Verify COOP/COEP headers are properly configured

**Models not found:**
- Run `npm run models:download` to download models
- Check `public/models/` directory exists and contains .bin files
- Try downloading models manually if automatic download fails

**Poor transcription quality:**
- Try a larger model size (Base or Small instead of Tiny)
- Enable noise reduction and echo cancellation
- Check microphone positioning and audio levels
- Ensure good audio quality (no background noise)

### Browser Compatibility

**Fully Supported:**
- Chrome 116+ (recommended)
- Edge 116+
- Opera 102+

**Partially Supported:**
- Firefox 119+ (AudioWorklet limitations)
- Safari 16+ (limited WASM support)

### Performance Optimization

- Use Chrome for best performance
- Enable hardware acceleration in browser
- Close unnecessary browser tabs
- Use Tiny model for real-time performance
- Use Base+ models for higher accuracy

## 📦 Building for Production

```bash
# Build the application
npm run build

# Preview the production build
npm run preview

# Build with WASM optimization (takes longer)
npm run build:wasm && npm run build
```

### Deployment Requirements

For production deployment, ensure your server:

1. **Serves proper COOP/COEP headers:**
   ```
   Cross-Origin-Opener-Policy: same-origin
   Cross-Origin-Embedder-Policy: require-corp
   ```

2. **Serves WASM files with correct MIME type:**
   ```
   application/wasm
   ```

3. **Enables GZIP/Brotli compression** for .wasm and model files

4. **Supports HTTPS** (required for getUserMedia API)

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- **Whisper.cpp** - Efficient Whisper inference implementation
- **Emscripten** - Toolchain for compiling to WebAssembly  
- **React Team** - Modern React framework
- **Vite Team** - Fast build tool and development server

## 📞 Support

- 📧 Email: support@voicenotetaker.app
- 🐛 Issues: [GitHub Issues](https://github.com/username/notetaker-react/issues)
- 📖 Documentation: [Wiki](https://github.com/username/notetaker-react/wiki)

---

**Privacy Notice**: This application processes all audio locally on your device using WebAssembly. No audio data is transmitted to external servers or stored remotely. All transcriptions remain private and under your control.