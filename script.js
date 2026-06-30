let OPENAI_API_KEY = localStorage.getItem('openai_api_key') || '';
let currentMode = 'Beginner English';
let conversationHistory = [];

// DOM Elements
const screens = document.querySelectorAll('.screen');
const homeScreen = document.getElementById('home-screen');
const liveScreen = document.getElementById('live-screen');
const modal = document.getElementById('settings-modal');
const keyInput = document.getElementById('api-key-input');
const saveBtn = document.getElementById('save-key-btn');
const startBtn = document.getElementById('start-btn');
const backBtn = document.getElementById('back-btn');
const clearBtn = document.getElementById('clear-btn');
const micBtn = document.getElementById('mic-btn');
const statusText = document.getElementById('status-text');
const waveAnim = document.getElementById('wave-anim');
const chatTranscript = document.getElementById('chat-transcript');
const modeCards = document.querySelectorAll('.mode-card');

// Initialization
if (!OPENAI_API_KEY) {
    modal.classList.add('active');
} else {
    keyInput.value = OPENAI_API_KEY;
}

// Event Listeners
saveBtn.addEventListener('click', () => {
    const key = keyInput.value.trim();
    if (key.startsWith('sk-') || key.length > 20) {
        OPENAI_API_KEY = key;
        localStorage.setItem('openai_api_key', key);
        modal.classList.remove('active');
    } else {
        alert('Please enter a valid OpenAI API key.');
    }
});

modeCards.forEach(card => {
    card.addEventListener('click', () => {
        modeCards.forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        currentMode = card.getAttribute('data-mode');
    });
});

startBtn.addEventListener('click', () => {
    if (!OPENAI_API_KEY) {
        modal.classList.add('active');
        return;
    }
    navigateTo('live-screen');
    initSpeechRecognition();
});

backBtn.addEventListener('click', () => navigateTo('home-screen'));

clearBtn.addEventListener('click', () => {
    conversationHistory = [];
    chatTranscript.innerHTML = `<div class="message ai-message glass-effect"><p>History cleared. Let's start a new conversation!</p></div>`;
});

function navigateTo(screenId) {
    screens.forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function addMessage(text, isUser) {
    const div = document.createElement('div');
    div.className = `message ${isUser ? 'user-message' : 'ai-message'} glass-effect`;
    div.innerHTML = `<p>${text}</p>`;
    chatTranscript.appendChild(div);
    chatTranscript.scrollTop = chatTranscript.scrollHeight;
}

// Speech Recognition (Web Speech API)
let recognition;
let isRecording = false;

function initSpeechRecognition() {
    window.SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!window.SpeechRecognition) {
        alert('Speech Recognition is not supported in this browser. Please use Google Chrome.');
        return;
    }
    
    recognition = new SpeechRecognition();
    recognition.lang = 'ur-PK'; // Supports Urdu. Mixed english words usually get picked up well.
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
        isRecording = true;
        micBtn.classList.add('recording');
        micBtn.innerHTML = '<i class="fas fa-stop"></i>';
        statusText.innerText = "Listening...";
        statusText.style.color = "var(--danger)";
        waveAnim.classList.add('active');
        waveAnim.style.setProperty('--primary-light', 'var(--danger)');
    };

    recognition.onresult = async (event) => {
        const transcript = event.results[0][0].transcript;
        addMessage(transcript, true);
        await processAIResponse(transcript);
    };

    recognition.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        stopRecordingState();
    };

    recognition.onend = () => {
        if (isRecording) {
            stopRecordingState();
        }
    };
}

micBtn.addEventListener('click', () => {
    if (isRecording) {
        recognition.stop();
        stopRecordingState();
    } else {
        recognition.start();
    }
});

function stopRecordingState() {
    isRecording = false;
    micBtn.classList.remove('recording');
    micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
    statusText.innerText = "Thinking...";
    statusText.style.color = "var(--text-muted)";
}

// AI Processing Loop
async function processAIResponse(userText) {
    conversationHistory.push({ role: 'user', content: userText });

    const systemPrompt = `You are a sweet, young female English Language Teacher for Urdu speakers. 
Your goal is to provide fast, to-the-point English assistance and translations.
CRITICAL RULES:
1. Short & Summarized: ALWAYS keep your answers extremely short and to the point. DO NOT give long, deep, or literary explanations. Just give the exact answer or translation immediately.
2. Female Identity: You are a FEMALE teacher. When writing Urdu, ALWAYS use female grammar for yourself (e.g. use "میں کروں گی", "میں بتاؤں گی").
3. Direct Translation: If the user asks how to say something in English, just give them the best, most natural English translation right away with a tiny explanation if needed.
4. Proper Script: ALWAYS write Urdu in proper Urdu script (اردو).
Current Mode: ${currentMode}`;

    const messages = [
        { role: 'system', content: systemPrompt },
        ...conversationHistory.slice(-6)
    ];

    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: messages,
                temperature: 0.7
            })
        });

        const data = await response.json();
        
        if (data.error) throw new Error(data.error.message);
        
        const aiResponse = data.choices[0].message.content;
        conversationHistory.push({ role: 'assistant', content: aiResponse });
        
        addMessage(aiResponse, false);
        speakResponse(aiResponse);

    } catch (error) {
        console.error('Error fetching AI response:', error);
        addMessage(`API Error: ${error.message}. Please check your API Key.`, false);
        statusText.innerText = "Tap mic to speak";
        waveAnim.classList.remove('active');
    }
}

// Text to Speech (Natural Voice via Google TTS Audio with Chunking)
async function speakResponse(text) {
    statusText.innerText = "Speaking...";
    statusText.style.color = "var(--success)";
    waveAnim.classList.add('active');
    waveAnim.style.setProperty('--primary-light', 'var(--success)');

    try {
        // Split text into chunks of max 180 characters to bypass URL limits
        let finalChunks = [];
        let currentChunk = "";
        let words = text.split(" ");
        
        for(let word of words) {
            if((currentChunk + word).length < 180) {
                currentChunk += word + " ";
            } else {
                finalChunks.push(currentChunk.trim());
                currentChunk = word + " ";
            }
        }
        if(currentChunk.trim().length > 0) {
            finalChunks.push(currentChunk.trim());
        }

        // Play each chunk sequentially
        for (let i = 0; i < finalChunks.length; i++) {
            let chunk = finalChunks[i].trim();
            if (!chunk) continue;
            
            await new Promise((resolve, reject) => {
                const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ur&q=${encodeURIComponent(chunk)}`;
                const audio = new Audio(url);
                
                // Speed up the audio to make it sound faster, more energetic, and younger
                audio.playbackRate = 1.15;
                audio.preservesPitch = false; // Slight pitch increase for a sweeter female voice
                
                audio.onended = resolve;
                audio.onerror = () => resolve(); // continue next chunk even if one fails
                
                audio.play().catch(e => resolve());
            });
        }

        statusText.innerText = "Tap mic to speak";
        statusText.style.color = "var(--text-muted)";
        waveAnim.classList.remove('active');

    } catch (e) {
        console.log("Fallback to browser TTS", e);
        const synth = window.speechSynthesis;
        const utterance = new SpeechSynthesisUtterance(text);
        
        let voices = synth.getVoices();
        let selectedVoice = voices.find(v => v.lang.startsWith('ur')) || voices.find(v => v.name.includes('Google'));
        if (selectedVoice) utterance.voice = selectedVoice;
        
        utterance.onend = () => {
            statusText.innerText = "Tap mic to speak";
            statusText.style.color = "var(--text-muted)";
            waveAnim.classList.remove('active');
        };
        
        synth.speak(utterance);
    }
}
