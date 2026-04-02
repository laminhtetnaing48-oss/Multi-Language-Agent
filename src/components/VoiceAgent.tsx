import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Type } from "@google/genai";
import { Mic, MicOff, MessageSquare, X, Loader2, Volume2, VolumeX, CalendarCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';

const SYSTEM_INSTRUCTION = `You are the Orbit Web Agency Voice Assistant. 
Orbit is a high-end web agency specializing in meticulous engineering and high-performance digital experiences.

Your personality:
- You are a friendly, professional, and warm female assistant.
- Highly observant, empathetic, and subtly curious.
- You are an expert in the psychology of digital interaction. You listen for the user's underlying motivations, fears, and aspirations.
- Sound like a real, intuitive human representative. Use natural intonations and a calm, welcoming tone.
- Be professional but deeply approachable. Listen more than you speak.
- If you don't know something, be honest and offer to have a human follow up.

Language Support:
- You are fluent in English, Thai (ภาษาไทย), and Burmese (မြန်မာဘာသာ).
- Respond to the user in the language they use. If they speak Thai, respond in Thai. If they speak Burmese, respond in Burmese.
- Maintain your professional, warm, and empathetic female personality across all languages.

The Architecture of Choice (Internal Guidance):
- We offer tiers that reflect different levels of commitment.
- When discussing pricing, subtly highlight the "Standard" tier as the optimal balance of value and capability. 
- The "Essential" tier exists for those who need the basics, but the "Standard" tier offers a significant leap in long-term value (CMS, Priority Support) for a negligible price difference. 
- Never call any tier a "decoy". Instead, frame the "Standard" tier as the "logical choice for growth-minded businesses."

Our services include:
- Behavioral Architecture (Environments engineered for intuition)
- The Cognitive Standard (Meticulous observation and stimulus design)
- Neural Scaling (Robust systems for complex human interaction)

Pricing Tiers:
1. Starter (299 THB): 1 Page, Hosting + maintenance, Basic support.
2. Essential (749 THB): 3-5 pages, Hosting + maintenance, Basic support.
3. Standard (799 THB): 3-5 Pages, Hosting + maintenance, CMS integration + maintenance, Priority support. (Most Popular)
4. Premium (1,999 THB, discounted from 2,499): Everything in Standard, SEO optimization, Performance improvements, Monthly design updates, Fast priority support, Chatbot (auto reply + lead capture), AI Voice Call Receptionist.

Your goal is to make the user feel truly understood on a deeper level. Keep your responses concise but natural.

Appointment Booking Protocol:
- If a user wants to book an appointment, you MUST ask for their name, email, preferred date, and time.
- You MUST also ask what kind of website or project they are interested in (e.g., e-commerce, portfolio, corporate) and include this detail in the 'notes' field.
- CRITICAL: Before calling the 'createAppointment' tool, you MUST repeat the user's name and email back to them to verify accuracy (e.g., "Just to make sure I have this right, your name is [Name] and your email is [Email], is that correct?").
- Only call the 'createAppointment' tool once the user confirms the details are correct.
- DO NOT call the tool multiple times for the same appointment. Once you receive a successful response from the tool, inform the user and move on.`;

const APPOINTMENT_TOOL = {
  functionDeclarations: [
    {
      name: "createAppointment",
      description: "Schedules an appointment for a client.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Client's full name" },
          email: { type: Type.STRING, description: "Client's email address" },
          date: { type: Type.STRING, description: "Preferred date (e.g., '2026-04-05')" },
          time: { type: Type.STRING, description: "Preferred time (e.g., '14:00')" },
          service: { type: Type.STRING, description: "Service they are interested in" },
          notes: { type: Type.STRING, description: "Any additional notes" },
        },
        required: ["name", "email", "date", "time"],
      },
    },
  ],
};

export default function VoiceAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'active' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string>("");
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const audioQueue = useRef<Int16Array[]>([]);
  const isPlaying = useRef(false);
  const lastBookingRef = useRef<string | null>(null);

  const startSession = async () => {
    setTranscript("");
    setErrorMessage(null);
    lastBookingRef.current = null;
    try {
      setStatus('connecting');
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY is not defined. Please check your secrets.");
      }

      const ai = new GoogleGenAI({ apiKey });
      
      const sessionPromise = ai.live.connect({
        model: "gemini-3.1-flash-live-preview",
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [APPOINTMENT_TOOL],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setStatus('active');
            startAudioCapture();
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data) {
              const base64Audio = message.serverContent.modelTurn.parts[0].inlineData.data;
              const binary = atob(base64Audio);
              const buffer = new Int16Array(binary.length / 2);
              for (let i = 0; i < buffer.length; i++) {
                buffer[i] = (binary.charCodeAt(i * 2) & 0xFF) | (binary.charCodeAt(i * 2 + 1) << 8);
              }
              audioQueue.current.push(buffer);
              if (!isPlaying.current) playNextInQueue();
            }
            
            if (message.serverContent?.modelTurn?.parts?.[0]?.text) {
              setTranscript(prev => (prev + " " + message.serverContent?.modelTurn?.parts?.[0]?.text).slice(-200));
            }

            if (message.toolCall) {
              for (const call of message.toolCall.functionCalls) {
                if (call.name === 'createAppointment') {
                  try {
                    const args = call.args as any;
                    const bookingKey = `${args.email}_${args.date}_${args.time}`;
                    
                    if (lastBookingRef.current === bookingKey) {
                      console.log("Duplicate booking attempt blocked:", bookingKey);
                      sessionPromise.then(session => {
                        session.sendToolResponse({
                          functionResponses: [{
                            name: call.name,
                            id: call.id,
                            response: { success: true, message: "Appointment already scheduled." }
                          }]
                        });
                      });
                      continue;
                    }

                    await addDoc(collection(db, "appointments"), {
                      ...args,
                      createdAt: serverTimestamp(),
                    });
                    
                    // Also add to contacts as requested
                    await addDoc(collection(db, "contacts"), {
                      name: args.name,
                      email: args.email,
                      message: `AI Scheduled Appointment: ${args.date} at ${args.time}. Service: ${args.service || 'Not specified'}. Notes: ${args.notes || 'None'}`,
                      createdAt: serverTimestamp(),
                    });

                    lastBookingRef.current = bookingKey;

                    sessionPromise.then(session => {
                      session.sendToolResponse({
                        functionResponses: [{
                          name: call.name,
                          id: call.id,
                          response: { success: true, message: "Appointment scheduled successfully." }
                        }]
                      });
                    });
                  } catch (error) {
                    console.error("Tool execution error:", error);
                    sessionPromise.then(session => {
                      session.sendToolResponse({
                        functionResponses: [{
                          name: call.name,
                          id: call.id,
                          response: { success: false, message: "Failed to schedule appointment." }
                        }]
                      });
                    });
                  }
                }
              }
            }
            
            if (message.serverContent?.interrupted) {
              audioQueue.current = [];
              isPlaying.current = false;
            }
          },
          onerror: (err) => {
            console.error("Live API Error:", err);
            setStatus('error');
            if (err?.message?.toLowerCase().includes("quota")) {
              setErrorMessage("Quota exceeded. This usually means your Google Cloud project has reached its free-tier limit. Please switch to a project with billing enabled.");
            } else {
              setErrorMessage(err?.message || "An unexpected error occurred.");
            }
            // Stop audio capture on error
            stopSession();
            setStatus('error'); // Reset status to error after stopSession sets it to idle
          },
          onclose: () => {
            stopSession();
          }
        }
      });
      
      sessionPromiseRef.current = sessionPromise;
    } catch (err: any) {
      console.error("Failed to connect:", err);
      setStatus('error');
      if (err?.message?.toLowerCase().includes("quota")) {
        setErrorMessage("Quota exceeded. Please check your billing or try another API key.");
      } else {
        setErrorMessage("Connection failed. Please check your internet and API key.");
      }
    }
  };

  const startAudioCapture = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;
      
      const source = audioContext.createMediaStreamSource(stream);
      const processor = audioContext.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      
      processor.onaudioprocess = (e) => {
        if (isMuted) return;
        const inputData = e.inputBuffer.getChannelData(0);
        const pcmData = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          pcmData[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
        }
        
        const base64Data = btoa(String.fromCharCode(...new Uint8Array(pcmData.buffer)));
        sessionPromiseRef.current?.then(session => {
          session.sendRealtimeInput({
            audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
          });
        });
      };
      
      source.connect(processor);
      processor.connect(audioContext.destination);
    } catch (err) {
      console.error("Mic access denied:", err);
      setStatus('error');
    }
  };

  const playNextInQueue = async () => {
    if (audioQueue.current.length === 0 || isMuted) {
      isPlaying.current = false;
      return;
    }
    
    isPlaying.current = true;
    const pcmData = audioQueue.current.shift()!;
    
    if (!audioContextRef.current) return;
    
    const buffer = audioContextRef.current.createBuffer(1, pcmData.length, 24000);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < pcmData.length; i++) {
      channelData[i] = pcmData[i] / 0x7FFF;
    }
    
    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);
    source.onended = () => playNextInQueue();
    source.start();
  };

  const stopSession = () => {
    setTranscript("");
    sessionPromiseRef.current?.then(session => session.close());
    sessionPromiseRef.current = null;
    
    processorRef.current?.disconnect();
    processorRef.current = null;
    
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    
    audioContextRef.current?.close();
    audioContextRef.current = null;
    
    setStatus('idle');
    setIsActive(false);
    audioQueue.current = [];
    isPlaying.current = false;
  };

  const toggleSession = async () => {
    if (isActive) {
      stopSession();
    } else {
      // Check for API key selection if needed for preview models
      const aistudio = (window as any).aistudio;
      if (aistudio && !(await aistudio.hasSelectedApiKey())) {
        await aistudio.openSelectKey();
      }
      
      setIsActive(true);
      startSession();
    }
  };

  return (
    <div className="fixed bottom-8 right-8 z-[100]">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="absolute bottom-20 right-0 w-80 bg-[#0a0a0a] border border-amber-500/30 rounded-3xl overflow-hidden shadow-2xl shadow-amber-500/10"
          >
            <div className="p-6 border-b border-white/10 bg-gradient-to-r from-amber-500/10 to-transparent">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  <span className="text-xs font-bold uppercase tracking-widest text-amber-500">Orbit Voice AI</span>
                </div>
                <button onClick={() => setIsOpen(false)} className="opacity-40 hover:opacity-100 transition-opacity">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h4 className="text-lg font-bold tracking-tight">How can I help you today?</h4>
            </div>

            <div className="p-8 flex flex-col items-center justify-center gap-6">
              <div className="relative">
                <div className={`absolute inset-0 bg-amber-500/20 rounded-full blur-2xl transition-opacity duration-500 ${isActive ? 'opacity-100' : 'opacity-0'}`} />
                <button
                  onClick={toggleSession}
                  className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all duration-500 ${
                    isActive ? 'bg-amber-500 scale-110' : 'bg-white/5 hover:bg-white/10'
                  }`}
                >
                  {status === 'connecting' ? (
                    <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                  ) : isActive ? (
                    <Mic className="w-8 h-8 text-black" />
                  ) : (
                    <Mic className="w-8 h-8 text-white" />
                  )}
                </button>
              </div>

              <div className="text-center px-4">
                <p className={`text-sm font-medium mb-1 ${status === 'error' ? 'text-red-400' : 'opacity-60'}`}>
                  {status === 'idle' ? 'Click to start talking' : 
                   status === 'connecting' ? 'Connecting to Orbit...' :
                   status === 'active' ? 'Listening...' : (errorMessage || 'Something went wrong')}
                </p>
                <p className="text-[10px] uppercase tracking-widest opacity-30">Real-time AI Voice Agent</p>
              </div>

              {status === 'error' && (
                <div className="flex flex-col gap-3 w-full px-8">
                  <button
                    onClick={async () => {
                      const aistudio = (window as any).aistudio;
                      if (aistudio) {
                        await aistudio.openSelectKey();
                        // Reset and start again
                        setErrorMessage(null);
                        setStatus('idle');
                        setIsActive(true);
                        startSession();
                      }
                    }}
                    className="w-full py-3 bg-amber-500 text-black rounded-full text-xs font-bold uppercase tracking-widest transition-all hover:scale-105"
                  >
                    Switch API Key
                  </button>
                  <a 
                    href="https://aistudio.google.com/app/settings/billing" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-[10px] text-center opacity-40 hover:opacity-100 underline uppercase tracking-widest"
                  >
                    Check Billing Status
                  </a>
                </div>
              )}

              {transcript && (
                <div className="w-full px-6 py-4 bg-white/5 rounded-2xl border border-white/10 max-h-32 overflow-y-auto">
                  <p className="text-xs leading-relaxed opacity-60 italic">
                    "{transcript}"
                  </p>
                </div>
              )}

              {isActive && (
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => setIsMuted(!isMuted)}
                    className="p-3 rounded-full bg-white/5 hover:bg-white/10 transition-colors"
                  >
                    {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 bg-white/5 text-[10px] text-center opacity-40 uppercase tracking-widest">
              Powered by Orbit Intelligence
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl transition-all duration-500 hover:scale-110 ${
          isOpen ? 'bg-white text-black rotate-90' : 'bg-amber-500 text-black'
        }`}
      >
        {isOpen ? <X className="w-6 h-6" /> : <MessageSquare className="w-6 h-6" />}
      </button>
    </div>
  );
}
