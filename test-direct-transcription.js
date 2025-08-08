// Direct transcription test using the application's transcription engine
import fs from 'fs';

console.log('=== Audio Transcription Test ===\n');

// Test audio files
const audioFiles = [
    {
        name: 'JFK Sample (WAV)',
        path: './public/jfk.wav',
        expected: 'Ask not what your country can do for you'
    },
    {
        name: 'Test Audio (MP3)', 
        path: './public/test-audio.mp3',
        expected: 'Unknown content'
    }
];

console.log('Available audio files for testing:');
audioFiles.forEach((file, index) => {
    if (fs.existsSync(file.path)) {
        const stats = fs.statSync(file.path);
        console.log(`${index + 1}. ${file.name}`);
        console.log(`   Path: ${file.path}`);
        console.log(`   Size: ${(stats.size / 1024).toFixed(2)} KB`);
        console.log(`   Modified: ${stats.mtime.toLocaleDateString()}`);
        console.log(`   Expected content: ${file.expected}\n`);
    } else {
        console.log(`${index + 1}. ${file.name} - FILE NOT FOUND at ${file.path}\n`);
    }
});

console.log('--- Test Instructions ---');
console.log('1. Open your browser to: http://localhost:5174');
console.log('2. Grant microphone permissions when prompted');
console.log('3. Wait for WASM initialization to complete');
console.log('4. Try the following tests:');
console.log('   a) Use microphone recording and speak clearly');
console.log('   b) Upload the JFK audio file (public/jfk.wav)');
console.log('   c) Upload the test MP3 file (public/test-audio.mp3)');
console.log('\n5. Expected results:');
console.log('   - JFK file should transcribe to: "Ask not what your country can do for you..."');
console.log('   - Live microphone should show real-time transcription');
console.log('   - Check browser console for any errors');

console.log('\n--- Server Information ---');
console.log('Development server: http://localhost:5174/');
console.log('Test page: http://localhost:5174/test-audio-transcription.html');
console.log('Audio files location: ./public/');

console.log('\n--- Quick Browser Test Commands ---');
console.log('Open browser developer console and run:');
console.log(`
// Test 1: Check if audio files are accessible
fetch('./jfk.wav').then(r => console.log('JFK file:', r.status === 200 ? 'OK' : 'FAILED'));
fetch('./test-audio.mp3').then(r => console.log('MP3 file:', r.status === 200 ? 'OK' : 'FAILED'));

// Test 2: Check microphone access
navigator.mediaDevices.getUserMedia({ audio: true })
  .then(stream => {
    console.log('Microphone: OK');
    stream.getTracks().forEach(track => track.stop());
  })
  .catch(err => console.log('Microphone: FAILED', err.message));
`);