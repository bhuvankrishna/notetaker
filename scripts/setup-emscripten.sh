#!/bin/bash
# Emscripten Setup Script
# Installs and configures Emscripten for WASM compilation

set -e

EMSDK_DIR="$HOME/emsdk"
EMSCRIPTEN_VERSION="latest"

echo "🚀 Setting up Emscripten for WASM compilation..."

# Check if emcc is already available
if command -v emcc &> /dev/null; then
    echo "✅ Emscripten is already installed:"
    emcc --version | head -1
    echo "   If you want to reinstall, remove $EMSDK_DIR and run this script again"
    exit 0
fi

# Check if emsdk directory exists but emcc is not in PATH
if [ -d "$EMSDK_DIR" ]; then
    echo "📁 Emscripten SDK directory found, activating..."
    cd "$EMSDK_DIR"
    source ./emsdk_env.sh
    
    if command -v emcc &> /dev/null; then
        echo "✅ Emscripten activated successfully"
        emcc --version | head -1
        exit 0
    else
        echo "⚠️ Emscripten SDK found but not properly configured, reinstalling..."
        cd ..
        rm -rf "$EMSDK_DIR"
    fi
fi

# Install Emscripten SDK
echo "📥 Installing Emscripten SDK..."

# Clone the repository
git clone https://github.com/emscripten-core/emsdk.git "$EMSDK_DIR"
cd "$EMSDK_DIR"

# Install and activate the latest version
echo "🔧 Installing Emscripten $EMSCRIPTEN_VERSION..."
./emsdk install $EMSCRIPTEN_VERSION

echo "🔧 Activating Emscripten..."
./emsdk activate $EMSCRIPTEN_VERSION

# Source the environment
source ./emsdk_env.sh

# Verify installation
if command -v emcc &> /dev/null; then
    echo "✅ Emscripten installed successfully!"
    echo "📋 Version information:"
    emcc --version | head -1
    echo ""
    echo "🎯 Next steps:"
    echo "   1. Run this to activate Emscripten in current shell:"
    echo "      source $EMSDK_DIR/emsdk_env.sh"
    echo ""
    echo "   2. Add to your ~/.bashrc or ~/.zshrc for persistent activation:"
    echo "      echo 'source $EMSDK_DIR/emsdk_env.sh' >> ~/.bashrc"
    echo ""
    echo "   3. Now you can run: npm run build:wasm"
else
    echo "❌ Emscripten installation failed"
    echo "   Please check the error messages above"
    exit 1
fi

# Create activation script for easy sourcing
cat > "$EMSDK_DIR/activate.sh" << EOF
#!/bin/bash
# Emscripten Environment Activation Script
source "$EMSDK_DIR/emsdk_env.sh"
echo "✅ Emscripten environment activated"
emcc --version | head -1
EOF

chmod +x "$EMSDK_DIR/activate.sh"

echo "💡 Pro tip: Run 'source $EMSDK_DIR/activate.sh' to quickly activate Emscripten"