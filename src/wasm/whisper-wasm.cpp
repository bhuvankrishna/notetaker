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
