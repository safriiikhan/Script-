import { useState, useEffect } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import { Video, Mic, Sparkles, LayoutTemplate, Play, CheckCircle2, Loader2, Download, Key } from 'lucide-react';

declare global {
  interface Window {
    aistudio?: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

type VideoStyle = 'hustle' | 'testimonial' | 'infographic';

interface Scene {
  id: string;
  description: string;
  voiceover: string;
  videoUrl?: string;
  audioBase64?: string;
  isGeneratingVideo?: boolean;
  isGeneratingAudio?: boolean;
}

export default function App() {
  const [selectedStyle, setSelectedStyle] = useState<VideoStyle | null>(null);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [isCheckingKey, setIsCheckingKey] = useState(true);

  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio?.hasSelectedApiKey) {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(hasKey);
      } else {
        setHasApiKey(true);
      }
      setIsCheckingKey(false);
    };
    checkKey();
  }, []);

  const handleSelectKey = async () => {
    if (window.aistudio?.openSelectKey) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  const handleApiError = (err: any) => {
    if (err.message?.includes('Requested entity was not found.')) {
      setHasApiKey(false);
      setError('API key not found or invalid. Please select your API key again.');
    } else {
      setError(err.message || 'An error occurred.');
    }
  };

  const styles = [
    {
      id: 'hustle',
      title: 'Hustle Montage',
      description: 'High-energy, fast-paced cuts showing cash, mobile phones, and quick earnings.',
      icon: <Play className="w-6 h-6" />,
    },
    {
      id: 'testimonial',
      title: 'Personal Testimonial',
      description: 'Relatable user stories sharing how the app helped them earn extra income.',
      icon: <Video className="w-6 h-6" />,
    },
    {
      id: 'infographic',
      title: 'Clean Infographic',
      description: 'Motion graphics explaining daily earnings, referral bonuses, and WhatsApp tasks.',
      icon: <LayoutTemplate className="w-6 h-6" />,
    },
  ];

  const generateScript = async () => {
    if (!selectedStyle) return;
    setIsGeneratingScript(true);
    setError(null);
    setScenes([]);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const prompt = `
        You are an expert marketing copywriter and video director.
        Create a 3-scene video script for "PakEarn", Pakistan's Top Earning App.
        Target audience: Pakistani smartphone users seeking supplemental income.
        Key features to highlight: Daily earnings, referral bonuses, WhatsApp tasks.
        Visual theme: Pakistani flag colors (green and white), cash, coins.
        
        Video Style: ${selectedStyle}
        
        Return the response strictly as a JSON array of scenes. Each scene must have:
        - "description": A detailed visual description of the scene (good for an AI video generator prompt).
        - "voiceover": The spoken text for the scene.
        
        Example format:
        [
          {
            "description": "A close-up of a smartphone screen showing a growing coin balance, with a green and white background.",
            "voiceover": "Want to earn extra cash every day right from your phone?"
          }
        ]
      `;

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      });

      const text = response.text;
      if (text) {
        const parsedScenes = JSON.parse(text);
        setScenes(
          parsedScenes.map((s: any, i: number) => ({
            id: `scene-${i}`,
            description: s.description,
            voiceover: s.voiceover,
          }))
        );
      }
    } catch (err: any) {
      handleApiError(err);
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const generateVideo = async (sceneId: string, description: string) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === sceneId ? { ...s, isGeneratingVideo: true } : s))
    );
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      let operation = await ai.models.generateVideos({
        model: 'veo-3.1-lite-generate-preview',
        prompt: description + " Cinematic, high quality, 4k resolution, photorealistic.",
        config: {
          numberOfVideos: 1,
          resolution: '1080p',
          aspectRatio: '9:16', // Portrait for mobile users
        },
      });

      while (!operation.done) {
        await new Promise((resolve) => setTimeout(resolve, 10000));
        operation = await ai.operations.getVideosOperation({ operation });
      }

      const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
      
      if (downloadLink) {
         // We need to fetch the video using the API key to get a playable blob
         const response = await fetch(downloadLink, {
            method: 'GET',
            headers: {
              'x-goog-api-key': process.env.GEMINI_API_KEY as string,
            },
          });
          const blob = await response.blob();
          const videoUrl = URL.createObjectURL(blob);

          setScenes((prev) =>
            prev.map((s) =>
              s.id === sceneId ? { ...s, videoUrl, isGeneratingVideo: false } : s
            )
          );
      } else {
          throw new Error("No video URL returned");
      }

    } catch (err: any) {
      handleApiError(err);
      setScenes((prev) =>
        prev.map((s) => (s.id === sceneId ? { ...s, isGeneratingVideo: false } : s))
      );
    }
  };

  const generateAudio = async (sceneId: string, voiceover: string) => {
    setScenes((prev) =>
      prev.map((s) => (s.id === sceneId ? { ...s, isGeneratingAudio: true } : s))
    );
    setError(null);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-preview-tts',
        contents: [{ parts: [{ text: voiceover }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Zephyr' }, // Energetic voice
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        setScenes((prev) =>
          prev.map((s) =>
            s.id === sceneId ? { ...s, audioBase64: base64Audio, isGeneratingAudio: false } : s
          )
        );
      } else {
          throw new Error("No audio data returned");
      }
    } catch (err: any) {
      handleApiError(err);
      setScenes((prev) =>
        prev.map((s) => (s.id === sceneId ? { ...s, isGeneratingAudio: false } : s))
      );
    }
  };

  const playAudio = (base64Audio: string) => {
    const binary = atob(base64Audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    
    const float32Data = new Float32Array(bytes.length / 2);
    const dataView = new DataView(bytes.buffer);
    for (let i = 0; i < float32Data.length; i++) {
        const int16 = dataView.getInt16(i * 2, true);
        float32Data[i] = int16 / 32768.0;
    }

    const audioBuffer = audioCtx.createBuffer(1, float32Data.length, 24000);
    audioBuffer.getChannelData(0).set(float32Data);

    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioCtx.destination);
    source.start();
  };

  if (isCheckingKey) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#006600]" />
      </div>
    );
  }

  if (!hasApiKey) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-white p-8 rounded-2xl shadow-sm max-w-md w-full border border-gray-200">
          <div className="w-16 h-16 bg-green-50 text-[#006600] rounded-full flex items-center justify-center mx-auto mb-6">
            <Key className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-4">API Key Required</h1>
          <p className="text-gray-600 mb-8">
            To generate high-quality videos with Veo, you need to select a paid Google Cloud API key. 
            <br /><br />
            <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-[#006600] hover:underline">
              Learn more about billing
            </a>
          </p>
          <button
            onClick={handleSelectKey}
            className="w-full bg-[#006600] hover:bg-green-800 text-white font-medium py-3 px-6 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <Key className="w-5 h-5" />
            Select API Key
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans pb-24">
      {/* Header */}
      <header className="bg-[#006600] text-white py-6 shadow-md">
        <div className="max-w-5xl mx-auto px-6 flex items-center gap-3">
          <Sparkles className="w-8 h-8 text-yellow-400" />
          <h1 className="text-2xl font-bold tracking-tight">PakEarn Marketing Studio</h1>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-12 space-y-12">
        {/* Step 1: Select Style */}
        <section>
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <span className="bg-[#006600] text-white w-8 h-8 rounded-full flex items-center justify-center text-sm">1</span>
            Select Video Style
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {styles.map((style) => (
              <button
                key={style.id}
                onClick={() => setSelectedStyle(style.id as VideoStyle)}
                className={`p-6 rounded-2xl border-2 text-left transition-all ${
                  selectedStyle === style.id
                    ? 'border-[#006600] bg-green-50 shadow-md'
                    : 'border-gray-200 bg-white hover:border-green-200 hover:shadow-sm'
                }`}
              >
                <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${
                  selectedStyle === style.id ? 'bg-[#006600] text-white' : 'bg-gray-100 text-gray-600'
                }`}>
                  {style.icon}
                </div>
                <h3 className="font-semibold text-lg mb-2">{style.title}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{style.description}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Step 2: Generate Script */}
        <section>
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <span className="bg-[#006600] text-white w-8 h-8 rounded-full flex items-center justify-center text-sm">2</span>
            Generate Script
          </h2>
          <button
            onClick={generateScript}
            disabled={!selectedStyle || isGeneratingScript}
            className="bg-[#006600] hover:bg-green-800 text-white px-8 py-3 rounded-full font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {isGeneratingScript ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Drafting Script...
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                Generate Script
              </>
            )}
          </button>
          
          {error && (
            <div className="mt-4 p-4 bg-red-50 text-red-700 rounded-lg text-sm">
              {error}
            </div>
          )}
        </section>

        {/* Step 3: Scenes & Media Generation */}
        {scenes.length > 0 && (
          <section>
            <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
              <span className="bg-[#006600] text-white w-8 h-8 rounded-full flex items-center justify-center text-sm">3</span>
              Produce Media
            </h2>
            <div className="space-y-8">
              {scenes.map((scene, index) => (
                <div key={scene.id} className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
                  <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center">
                    <h3 className="font-semibold text-gray-800">Scene {index + 1}</h3>
                  </div>
                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Script Details */}
                    <div className="space-y-6">
                      <div>
                        <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Visual Prompt</h4>
                        <p className="text-gray-700 text-sm">{scene.description}</p>
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Voiceover</h4>
                        <p className="text-gray-700 text-sm italic">"{scene.voiceover}"</p>
                      </div>
                      
                      <div className="flex gap-3 pt-4">
                        <button
                          onClick={() => generateVideo(scene.id, scene.description)}
                          disabled={scene.isGeneratingVideo || !!scene.videoUrl}
                          className="flex-1 bg-gray-900 hover:bg-gray-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {scene.isGeneratingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                          {scene.videoUrl ? 'Video Ready' : 'Generate Video'}
                        </button>
                        <button
                          onClick={() => generateAudio(scene.id, scene.voiceover)}
                          disabled={scene.isGeneratingAudio || !!scene.audioBase64}
                          className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-900 px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {scene.isGeneratingAudio ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                          {scene.audioBase64 ? 'Audio Ready' : 'Generate Audio'}
                        </button>
                      </div>
                    </div>

                    {/* Media Preview */}
                    <div className="bg-gray-100 rounded-xl flex flex-col items-center justify-center p-4 min-h-[300px] relative overflow-hidden">
                      {scene.videoUrl ? (
                        <>
                          <video 
                            src={scene.videoUrl} 
                            controls 
                            className="absolute inset-0 w-full h-full object-contain bg-black"
                            autoPlay
                            loop
                          />
                          <div className="absolute top-4 right-4 z-10">
                            <a
                              href={scene.videoUrl}
                              download={`pakearn-scene-${index + 1}.mp4`}
                              className="flex items-center gap-2 bg-black/60 hover:bg-black/80 backdrop-blur-sm text-white px-4 py-2 rounded-lg text-sm font-medium shadow-lg transition-colors"
                              title="Download Video"
                            >
                              <Download className="w-4 h-4" />
                              Download
                            </a>
                          </div>
                        </>
                      ) : (
                        <div className="text-gray-400 flex flex-col items-center gap-2 text-center px-4">
                          {scene.isGeneratingVideo ? (
                            <>
                              <Loader2 className="w-8 h-8 animate-spin text-[#006600]" />
                              <span className="text-sm">Generating video with Veo...<br/>(This takes a few minutes)</span>
                            </>
                          ) : (
                            <>
                              <Video className="w-8 h-8 opacity-50" />
                              <span className="text-sm">No video generated yet</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    
                    {/* Audio Preview */}
                    {scene.audioBase64 && (
                       <div className="col-span-full bg-green-50 rounded-lg p-4 flex items-center justify-between border border-green-100">
                          <div className="flex items-center gap-3 text-green-800">
                            <CheckCircle2 className="w-5 h-5" />
                            <span className="text-sm font-medium">Voiceover generated successfully</span>
                          </div>
                          <button 
                            onClick={() => playAudio(scene.audioBase64!)}
                            className="bg-white text-green-700 px-4 py-2 rounded-md text-sm font-medium shadow-sm hover:bg-green-50 flex items-center gap-2"
                          >
                            <Play className="w-4 h-4" />
                            Play Audio
                          </button>
                       </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
