#!/bin/bash
# Whisper.cpp Setup Script
# Clones and sets up the whisper.cpp repository for WASM compilation

set -e

WHISPER_REPO="https://github.com/ggerganov/whisper.cpp.git"
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WASM_DIR="$PROJECT_ROOT/src/wasm"
WHISPER_DIR="$WASM_DIR/whisper.cpp"

echo "🚀 Setting up Whisper.cpp for React app..."

# Create wasm directory if it doesn't exist
mkdir -p "$WASM_DIR"

# Clone or update Whisper.cpp
if [ ! -d "$WHISPER_DIR" ]; then
    echo "📥 Cloning Whisper.cpp repository..."
    git clone "$WHISPER_REPO" "$WHISPER_DIR"
    echo "✅ Whisper.cpp cloned successfully"
elif [ ! -f "$WHISPER_DIR/.git/config" ]; then
    echo "⚠️ Invalid whisper.cpp directory found, removing..."
    rm -rf "$WHISPER_DIR"
    echo "📥 Cloning fresh Whisper.cpp repository..."
    git clone "$WHISPER_REPO" "$WHISPER_DIR"
    echo "✅ Whisper.cpp cloned successfully"
else
    echo "📂 Whisper.cpp repository exists, checking for updates..."
    cd "$WHISPER_DIR"
    
    # Check if we can update (has internet and clean repo)
    if git fetch --dry-run 2>/dev/null; then
        LOCAL_COMMIT=$(git rev-parse HEAD)
        REMOTE_COMMIT=$(git rev-parse origin/master)
        
        if [ "$LOCAL_COMMIT" != "$REMOTE_COMMIT" ]; then
            echo "🔄 Updates available, pulling latest changes..."
            git pull
            echo "✅ Repository updated"
        else
            echo "✅ Repository is up to date"
        fi
    else
        echo "ℹ️ No internet or repository issues, using existing code"
    fi
    
    cd "$PROJECT_ROOT"
fi

# Create a simple whisper-wasm.cpp wrapper file for the React app
cat > "$WASM_DIR/whisper-wasm.cpp" << 'EOF'
/**
 * Whisper WASM Wrapper for React App
 * Provides C++ bindings for whisper.cpp functionality
 */

#include <emscripten/bind.h>
#include <emscripten/emscripten.h>
#include "whisper.h"
#include <string>
#include <vector>

using namespace emscripten;

class WhisperProcessor {
private:
    whisper_context* ctx = nullptr;

public:
    WhisperProcessor() {}
    
    ~WhisperProcessor() {
        if (ctx) {
            whisper_free(ctx);
        }
    }
    
    bool initialize(const std::string& model_path) {
        ctx = whisper_init_from_file(model_path.c_str());
        return ctx != nullptr;
    }
    
    std::string transcribe(const std::vector<float>& audio_data) {
        if (!ctx) {
            return "Error: Model not initialized";
        }
        
        whisper_full_params params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
        params.print_realtime = false;
        params.print_progress = false;
        params.print_timestamps = false;
        params.print_special = false;
        params.translate = false;
        params.language = "en";
        params.n_threads = 1;
        
        if (whisper_full(ctx, params, audio_data.data(), audio_data.size()) != 0) {
            return "Error: Transcription failed";
        }
        
        std::string result;
        const int n_segments = whisper_full_n_segments(ctx);
        
        for (int i = 0; i < n_segments; ++i) {
            const char* text = whisper_full_get_segment_text(ctx, i);
            result += text;
        }
        
        return result;
    }
};

EMSCRIPTEN_BINDINGS(whisper_module) {
    class_<WhisperProcessor>("WhisperProcessor")
        .constructor<>()
        .function("initialize", &WhisperProcessor::initialize)
        .function("transcribe", &WhisperProcessor::transcribe)
        ;
        
    register_vector<float>("VectorFloat");
}
EOF

echo "✅ Whisper.cpp setup completed for React app!"
echo "📁 Repository location: $WHISPER_DIR"
echo "📁 WASM wrapper: $WASM_DIR/whisper-wasm.cpp"
echo ""
echo "🎯 Next steps:"
echo "   1. Run: npm run emscripten:setup   (to install Emscripten)"
echo "   2. Run: npm run build:wasm         (to build WASM files)"
echo "   3. Run: npm run download:models    (to download Whisper models)"