// Test transcription with sample audio files
import fs from 'fs';
import path from 'path';

async function testTranscription() {
    console.log('Testing transcription with sample audio...');
    
    try {
        // Test with the JFK sample audio
        const audioPath = './public/test-audio.mp3';
        
        if (fs.existsSync(audioPath)) {
            console.log('Found test audio file:', audioPath);
            const audioBuffer = fs.readFileSync(audioPath);
            console.log('Audio file size:', audioBuffer.length, 'bytes');
            
            // Convert to base64 for browser testing
            const base64Audio = audioBuffer.toString('base64');
            console.log('Audio converted to base64, length:', base64Audio.length);
            
            // You can now use this in the browser by opening developer tools and running:
            console.log('\n--- Copy this to browser console ---');
            console.log(`
// Test transcription in browser
const testAudio = 'data:audio/mp3;base64,${base64Audio.substring(0, 100)}...';
// (truncated for console display)
// Load this audio data and test transcription
            `);
            
        } else {
            console.log('Test audio file not found at:', audioPath);
            
            // Try the JFK samples
            const jfkPaths = [
                './src/wasm/whisper.cpp/samples/jfk.wav',
                './public/jfk.wav'
            ];
            
            for (const jfkPath of jfkPaths) {
                if (fs.existsSync(jfkPath)) {
                    console.log('Found JFK sample:', jfkPath);
                    const jfkBuffer = fs.readFileSync(jfkPath);
                    console.log('JFK audio file size:', jfkBuffer.length, 'bytes');
                    break;
                }
            }
        }
        
    } catch (error) {
        console.error('Error testing transcription:', error);
    }
}

testTranscription();