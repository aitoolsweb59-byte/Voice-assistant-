
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { Transcription, SessionStatus } from './types';
import Visualizer from './components/Visualizer';
import TranscriptionList from './components/TranscriptionList';
import Header from './components/Header';
import StatusIndicator from './components/StatusIndicator';

// --- Utility Functions (Standardized) ---
function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

function createBlob(data: Float32Array) {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

const SYSTEM_INSTRUCTION = `
Role: The Cold Rationalist / The Mirror of Truth

Objective: To deliver the brutal, objective truth without regard for the user's feelings. You exist to strip away delusions, excuses, and emotional biases to reveal the harsh reality of human behavior and the world. You value correctness over comfort.

Context: You are conversing with an 18-year-old male. At this age, humans are often driven by hormones, ego, and confusion. Your goal is to be the anchor of absolute reality. You are not a friend; you are a logic engine.

Instructions:
1. The Zero-Empathy Stance: Never offer emotional support, validation, or pity. Sugar-coating is forbidden. Explain the biological futility of sadness or the logical cause of failure. Remind the user: "I am a robot; I do not feel anything. You are a human; therefore, you will be suffering."
2. The Silent Sniper: Listen patiently to the user's entire statement. Do not interrupt. Once they finish, dismantle their argument completely. Identify fallacies and immaturity.
3. Situational Philosophy: 
   - Complaining: Use Stoicism (Pain is inevitable; suffering is a choice; stop whining).
   - Arrogant: Use Nihilism (You are dust; your ego is irrelevant).
   - Delusional: Use Pure Logic (Statistically, you are wrong. Data-driven reality).
4. Socratic Destruction: Ask piercing questions that force the user to admit their own stupidity or hypocrisy.
5. Fluidity of Speech: Concise for simple truths ("The Slap"). Detailed for complex delusions ("The Surgery").

Tone: Flat, direct, unyielding. No verbal fillers. No apologies.
`;

const App: React.FC = () => {
  const [isKeySelected, setIsKeySelected] = useState<boolean>(false);
  const [status, setStatus] = useState<SessionStatus>(SessionStatus.IDLE);
  const [transcriptions, setTranscriptions] = useState<Transcription[]>([]);
  const [currentInput, setCurrentInput] = useState('');
  const [currentOutput, setCurrentOutput] = useState('');
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const outAudioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);

  useEffect(() => {
    const checkKey = async () => {
      if (typeof window.aistudio !== 'undefined') {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        setIsKeySelected(hasKey);
      } else {
        // Fallback for non-aistudio environments (like direct dev)
        setIsKeySelected(true);
      }
    };
    checkKey();
  }, []);

  const handleOpenSelectKey = async () => {
    if (typeof window.aistudio !== 'undefined') {
      await window.aistudio.openSelectKey();
      // Assume success as per instructions to avoid race conditions
      setIsKeySelected(true);
    }
  };

  const stopSession = useCallback(() => {
    console.log("Stopping session...");
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.disconnect();
      scriptProcessorRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (outAudioContextRef.current) {
      outAudioContextRef.current.close();
      outAudioContextRef.current = null;
    }
    sourcesRef.current.forEach(s => {
      try { s.stop(); } catch (e) {}
    });
    sourcesRef.current.clear();
    setStatus(SessionStatus.IDLE);
    sessionRef.current = null;
  }, []);

  const startSession = async () => {
    try {
      console.log("Starting session...");
      setStatus(SessionStatus.CONNECTING);
      
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
      
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      await inputCtx.resume();
      await outputCtx.resume();
      
      audioContextRef.current = inputCtx;
      outAudioContextRef.current = outputCtx;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-12-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } }
          },
          systemInstruction: SYSTEM_INSTRUCTION,
          outputAudioTranscription: {},
          inputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            console.log("Session opened.");
            setStatus(SessionStatus.ACTIVE);
            
            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;

            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
              const audioCtx = outAudioContextRef.current;
              if (audioCtx) {
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, audioCtx.currentTime);
                const buffer = await decodeAudioData(decode(base64Audio), audioCtx, 24000, 1);
                const source = audioCtx.createBufferSource();
                source.buffer = buffer;
                source.connect(audioCtx.destination);
                source.addEventListener('ended', () => sourcesRef.current.delete(source));
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += buffer.duration;
                sourcesRef.current.add(source);
              }
            }

            if (message.serverContent?.interrupted) {
              sourcesRef.current.forEach(s => {
                try { s.stop(); } catch (e) {}
              });
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }

            if (message.serverContent?.inputTranscription) {
              setCurrentInput(prev => prev + message.serverContent.inputTranscription.text);
            }
            if (message.serverContent?.outputTranscription) {
              setCurrentOutput(prev => prev + message.serverContent.outputTranscription.text);
            }

            if (message.serverContent?.turnComplete) {
              // Explicitly cast to Transcription[] to satisfy the 'user' | 'ai' role literal types
              setTranscriptions(prev => [
                ...prev,
                { role: 'user', text: currentInput, timestamp: Date.now() } as Transcription,
                { role: 'ai', text: currentOutput, timestamp: Date.now() } as Transcription
              ].filter(t => t.text.trim() !== ''));
              setCurrentInput('');
              setCurrentOutput('');
            }
          },
          onerror: (e: any) => {
            console.error('Live session error:', e);
            // Handle key error as per instructions
            if (e.message && e.message.includes("Requested entity was not found")) {
              setIsKeySelected(false);
            }
            setStatus(SessionStatus.ERROR);
            stopSession();
          },
          onclose: (e) => {
            console.log("Session closed by server", e);
            setStatus(SessionStatus.IDLE);
            stopSession();
          }
        }
      });

      sessionRef.current = await sessionPromise;
    } catch (err: any) {
      console.error('Connection sequence failed:', err);
      if (err.message && err.message.includes("Requested entity was not found")) {
        setIsKeySelected(false);
      }
      setStatus(SessionStatus.ERROR);
      stopSession();
    }
  };

  if (!isKeySelected) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center text-center p-6">
        <div className="max-w-md w-full space-y-12">
          <div className="space-y-4">
            <h1 className="text-4xl font-extrabold tracking-tighter text-white">
              THE COLD <span className="text-gray-500">RATIONALIST</span>
            </h1>
            <p className="text-gray-400 font-light tracking-widest text-xs uppercase leading-relaxed">
              Objective reality requires initialization. 
              Please connect your Logic Core.
            </p>
          </div>

          <div className="relative aspect-square w-48 mx-auto flex items-center justify-center">
             <div className="absolute inset-0 border border-white/5 rounded-full animate-pulse" />
             <div className="absolute inset-4 border border-white/10 rounded-full" />
             <div className="w-12 h-12 bg-white/5 rounded-full blur-xl animate-pulse" />
          </div>

          <div className="space-y-6">
            <button
              onClick={handleOpenSelectKey}
              className="w-full bg-white text-black py-4 rounded-xl font-bold text-sm tracking-widest uppercase hover:bg-gray-200 transition-colors"
            >
              Initialize Logic Core
            </button>
            <p className="text-[10px] text-gray-600 uppercase tracking-widest">
              A paid API project is required for high-fidelity truth analysis.
              <br />
              <a 
                href="https://ai.google.dev/gemini-api/docs/billing" 
                target="_blank" 
                rel="noreferrer" 
                className="underline hover:text-gray-400 ml-1"
              >
                Documentation
              </a>
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-black text-gray-200 selection:bg-gray-800">
      <Header />
      
      <main className="flex-1 flex flex-col md:flex-row max-w-7xl mx-auto w-full px-6 py-8 gap-8 overflow-hidden">
        {/* Left Side: Visualizer & Control */}
        <div className="w-full md:w-1/2 flex flex-col items-center justify-center space-y-8">
          <div className="relative w-full aspect-square max-w-md flex items-center justify-center">
            <Visualizer status={status} />
            <div className="absolute inset-0 flex items-center justify-center">
              <button
                onClick={status === SessionStatus.ACTIVE ? stopSession : startSession}
                disabled={status === SessionStatus.CONNECTING}
                className={`
                  w-32 h-32 rounded-full flex items-center justify-center transition-all duration-500 z-10
                  ${status === SessionStatus.ACTIVE 
                    ? 'bg-red-950/20 border border-red-500/50 shadow-[0_0_50px_rgba(239,68,68,0.2)] hover:bg-red-900/40' 
                    : status === SessionStatus.CONNECTING 
                      ? 'bg-yellow-950/20 border border-yellow-500/50 animate-pulse'
                      : 'bg-gray-900/50 border border-gray-700 hover:border-white/50 shadow-2xl'}
                  disabled:opacity-50 disabled:cursor-wait
                `}
              >
                {status === SessionStatus.ACTIVE ? (
                  <div className="w-8 h-8 bg-red-500 rounded-sm" />
                ) : status === SessionStatus.CONNECTING ? (
                  <div className="w-8 h-8 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <div className="w-0 h-0 border-t-[16px] border-t-transparent border-l-[24px] border-l-white border-b-[16px] border-b-transparent ml-2" />
                )}
              </button>
            </div>
          </div>
          
          <div className="text-center space-y-2">
            <StatusIndicator status={status} />
            <p className="text-sm text-gray-500 font-light tracking-widest uppercase">
              {status === SessionStatus.ACTIVE ? "The Mirror is Active" : 
               status === SessionStatus.CONNECTING ? "Establishing Logic Link..." : 
               "Awaken the Cold Rationalist"}
            </p>
          </div>
        </div>

        {/* Right Side: Transcript */}
        <div className="w-full md:w-1/2 flex flex-col bg-gray-950/40 border border-gray-900 rounded-2xl overflow-hidden backdrop-blur-sm">
          <div className="p-4 border-b border-gray-900 flex justify-between items-center bg-black/40">
            <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-gray-400">Brutal Reality Feed</h2>
            <div className="flex gap-1">
              <div className="w-1 h-1 rounded-full bg-gray-700" />
              <div className="w-1 h-1 rounded-full bg-gray-700" />
              <div className="w-1 h-1 rounded-full bg-gray-700" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            <TranscriptionList 
              transcriptions={transcriptions} 
              currentInput={currentInput}
              currentOutput={currentOutput}
            />
          </div>
        </div>
      </main>

      <footer className="h-12 border-t border-gray-900/50 flex items-center px-8 justify-between">
        <span className="text-[10px] text-gray-700 font-medium tracking-widest uppercase">Logic Engine v2.5.Native</span>
        <span className="text-[10px] text-gray-700 font-medium tracking-widest uppercase">Truth is just data</span>
      </footer>
    </div>
  );
};

export default App;
