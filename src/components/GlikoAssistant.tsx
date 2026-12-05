import { Haptics } from '../lib/haptics';
import { safeJsonParse } from '../lib/utils';
import { useAuthStore } from '../stores/useAuthStore';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLogsStore } from "../stores/useLogsStore";
import { motion, AnimatePresence } from 'motion/react';
import { 
 Send, 
 User, 
 Sparkles, 
 Trash2, 
 Volume2,
 VolumeX,
 Lightbulb,
 Cpu,
 Brain,
 Mic,
 Activity,
 Zap,
 ArrowRight,
 X
} from 'lucide-react';
import { geminiService } from '../services/gemini';
import { cn, getTrendInfo } from '../lib/utils';
import { LogEntry, UserSettings, AssistantMessage } from '../types';
import { SKINS, ACCESSORIES } from '../data/petDatabase';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import toast from 'react-hot-toast';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

export default function GlikoAssistant({ 
 settings,
 petData,
 onAddToPlate,
 messages,
 setMessages,
 isTyping,
 onSend,
 onClose}: { 
  
 
 settings?: UserSettings;
 petData?: any;
 onAddToPlate?: (item: any) => void;
 messages: AssistantMessage[];
 setMessages: React.Dispatch<React.SetStateAction<AssistantMessage[]>>;
 isTyping: boolean;
 onSend: (text: string) => void;
 onClose?: () => void;
}) {
  const user = useAuthStore(state => state.user);

  const { t } = useTranslation();
  const isChild = settings?.childMode ?? false;
  const logs = useLogsStore((state) => state.logs);
  const glEntry = useMemo(() => {
    return (logs || []).find((l: any) => l.type === 'glucose' || l.type === 'sgv');
  }, [logs]);
  const currentBg = glEntry?.value ? Math.round(glEntry.value) : null;
  const currentTrend = glEntry?.direction || glEntry?.trend || null;

  const [activeAiModel, setActiveAiModel] = useState(() => (typeof window !== 'undefined' ? localStorage.getItem('glikocontrol_last_ai_model') : null) || 'gemini-3.6-flash');

  useEffect(() => {
    const handleModelUsed = (e: any) => {
      if (e.detail?.model) {
        setActiveAiModel(e.detail.model);
      }
    };
    window.addEventListener('glikocontrol_ai_model_used', handleModelUsed);
    return () => window.removeEventListener('glikocontrol_ai_model_used', handleModelUsed);
  }, []);
 const assistantName = isChild 
    ? (petData?.name || t('auto.asystent_gliko', { defaultValue: "Asystent Gliko" })) 
    : t('assistant.title', { defaultValue: "Asystent Diabetyka AI" });

 useEffect(() => {
 if (messages.length === 0) {
 setMessages([
 {
 id: 'initial',
 role: 'model',
 text: i18n.t('auto.witam_jestem_twoim_asystentem', { defaultValue: 'Witam, jestem Twoim asystentem.' }),
 timestamp: Date.now()
 }
 ]);
 }
 }, [messages.length, isChild]);

 useEffect(() => {
 const query = sessionStorage.getItem('bot_initial_query');
 if (query) {
 sessionStorage.removeItem('bot_initial_query');
 setTimeout(() => {
 onSend(query);
 }, 500);
 }
 }, []); // eslint-disable-line react-hooks/exhaustive-deps

 const [input, setInput] = useState('');
 const [isListening, setIsListening] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
 const [voiceEnabled, setVoiceEnabled] = useState(() =>
   safeJsonParse<boolean>(localStorage.getItem('gliko_assistant_voice'), false)
 );
 const [isSpeaking, setIsSpeaking] = useState(false);
 const [imageError, setImageError] = useState<string | null>(null);
 
 const scrollRef = useRef<HTMLDivElement>(null);
 const recognitionRef = useRef<any>(null);

 useEffect(() => {
 localStorage.setItem('gliko_assistant_voice', JSON.stringify(voiceEnabled));
 }, [voiceEnabled]);

 useEffect(() => {
 if (scrollRef.current) {
 scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
 }
 const lastMsg = messages[messages.length - 1];
 if (lastMsg?.role === 'model' && Date.now() - lastMsg.timestamp < 2000) {
 speak(lastMsg.text);
 }
 }, [messages]);

 useEffect(() => {
  const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (SpeechRecognitionAPI) {
  recognitionRef.current = new SpeechRecognitionAPI();
  recognitionRef.current.continuous = false;
  recognitionRef.current.lang = 'pl-PL';
 
 recognitionRef.current.onresult = (event: any) => {
 const transcript = event.results[0][0].transcript;
 setInput(transcript);
 setIsListening(false);
 setTimeout(() => handleSend(transcript), 500);
 };

 recognitionRef.current.onerror = () => setIsListening(false);
 recognitionRef.current.onend = () => setIsListening(false);
 }
 }, []);

 const toggleListening = async () => {
 if (isListening) {
 if (!Capacitor.isNativePlatform()) {
 recognitionRef.current?.stop();
 }
 setIsListening(false);
 } else {
 if (Capacitor.isNativePlatform()) {
 try {
 const permStatus = await SpeechRecognition.checkPermissions();
 if (permStatus.speechRecognition !== 'granted') {
 const reqStatus = await SpeechRecognition.requestPermissions();
 if (reqStatus.speechRecognition !== 'granted') {
 toast.error('Brak uprawnień do mikrofonu! Zezwól na nagrywanie w ustawieniach Androida.');
 return;
 }
 }
 setIsListening(true);
 const { matches } = await SpeechRecognition.start({
 language: 'pl-PL',
 maxResults: 1,
 prompt: i18n.t('auto.mow_teraz', { defaultValue: 'Mów teraz...' }),
 partialResults: false,
 popup: true
 });
 if (matches && matches.length > 0) {
 const transcript = matches[0];
 setInput(transcript);
 handleSend(transcript);
 }
 setIsListening(false);
 return;
 } catch (e) {
 console.error('Native speech recognition error:', e);
 setIsListening(false);
 toast.error('Nie udało się uruchomić mikrofonu natywnego.');
 return;
 }
 }
 
 setInput('');
 try {
 recognitionRef.current?.start();
 setIsListening(true);
 } catch (e) {
 console.error('Speech recognition start error:', e);
 toast.error('Nie udało się uruchomić mikrofonu.');
 }
 }
 };

 const speak = (text: string) => {
 if (!voiceEnabled || !window.speechSynthesis) return;
 const cleanText = text.replace(/<[^>]*>/g, '').replace(/\*/g, '');
 window.speechSynthesis.cancel();
 const utterance = new SpeechSynthesisUtterance(cleanText);
 utterance.lang = 'pl-PL';
 utterance.rate = isChild ? 1.1 : 1.0;
 utterance.pitch = isChild ? 1.2 : 0.9;
 utterance.onstart = () => setIsSpeaking(true);
 utterance.onend = () => setIsSpeaking(false);
 window.speechSynthesis.speak(utterance);
 };

 const handleSend = async (overrideInput?: string) => {
 const messageText = overrideInput || input;
 if (!messageText.trim() || isTyping) return;
 onSend(messageText);
 setInput('');
 };

  const handleConfirmClear = () => {
    setShowClearConfirm(false);
    Haptics.medium();
    setMessages([{
      id: 'initial-' + Date.now(),
      role: 'model',
      text: isChild 
        ? i18n.t('auto.czesc_znowu_o_czym_chcesz_tera', { defaultValue: "Cześć znowu! ✨ W czym mogę Ci dzisiaj pomóc?" })
        : i18n.t('auto.witam_jestem_twoim_asystentem', { defaultValue: 'Witaj, w czym mogę Ci dzisiaj pomóc?' }),
      timestamp: Date.now()
    }]);
    toast.success(t('auto.rozmowa_wyczyszczona', { defaultValue: "Rozmowa została wyczyszczona" }));
  };

  const clearChat = () => {
    Haptics.light();
    setShowClearConfirm(true);
  };

 const adultSuggestions = settings?.treatmentMode === 'diet_only' ? [
 i18n.t('auto.ocena_zbilansowania_diety', { defaultValue: 'Ocena zbilansowania diety' }),
 i18n.t('auto.korelacja_posilkow', { defaultValue: i18n.t('auto.korelacja_posilkow', { defaultValue: "Korelacja posiłków" }) }),
 i18n.t('auto.sprawdz_wartosci_odzywcze', { defaultValue: 'Sprawdź wartości odżywcze' }),
 i18n.t('auto.zamienniki_produktow', { defaultValue: 'Zamienniki produktów' }),
 i18n.t('auto.przepisy_niskoglikemiczne', { defaultValue: 'Przepisy niskoglikemiczne' })
 ] : [
 i18n.t('auto.analiza_tir', { defaultValue: 'Analiza TIR' }),
 i18n.t('auto.korelacja_posilkow', { defaultValue: i18n.t('auto.korelacja_posilkow', { defaultValue: "Korelacja posiłków" }) }),
 i18n.t('auto.trendy_glikemii', { defaultValue: 'Trendy Glikemii' }),
 i18n.t('auto.odczyty_nocne', { defaultValue: 'Odczyty Nocne' }),
 i18n.t('auto.model_bazalny', { defaultValue: 'Model Bazalny' })
 ];

 const suggestions = isChild ? [
 i18n.t('auto.jak_rano', { defaultValue: "Jak rano?" }),
 i18n.t('auto.co_powiedziec_rodzicom', { defaultValue: "Co powiedzieć rodzicom?" }),
 i18n.t('auto.cos_do_zabawy', { defaultValue: "Coś do zabawy ✨" }),
 i18n.t('auto.czuje_sie_zle', { defaultValue: "Czuję się źle" }),
 i18n.t('auto.porozmawiajmy', { defaultValue: "Porozmawiajmy 💬" })
 ] : adultSuggestions;

 const renderAvatar = (size: 'sm' | 'md' | 'lg' = 'md') => {
 if (!isChild) {
 return null;
 }

 // Children Mode: Render Pet
 let src = '';
 let emoji = '';
 
 const targetSkin = petData?.skin || 'default';
 const foundSkin = SKINS.find(s => s.id === targetSkin);
 if (foundSkin) {
 emoji = foundSkin.icon;
 if (foundSkin.imageUrl) src = foundSkin.imageUrl;
 }

 if (!src) {
 const lvl = petData?.level || 1;
 if (lvl < 5) {
 src = 'https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Food/Egg.png';
 emoji = '🥚';
 } else if (lvl < 10) {
 src = 'https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Animals/Turtle.png';
 emoji = '🐢'; 
 } else if (lvl < 15) {
 src = 'https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Animals/Sauropod.png';
 emoji = '🦕';
 } else if (lvl < 20) {
 src = 'https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Animals/T-Rex.png';
 emoji = '🦖';
 } else {
 src = 'https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Animals/Dragon.png';
 emoji = '🐉';
 }
 }

 const currentAccId = petData?.currentAccessory || 'none';
 const currentAccessory = ACCESSORIES.find(a => a.id === currentAccId);

 const containerClasses = cn(
 "relative bg-white/30 dark:bg-[#121212]/50 rounded-full flex items-center justify-center overflow-hidden backdrop-blur-xl",
 size === 'sm' ? "w-10 h-10" : size === 'md' ? "w-14 h-14" : "w-16 h-16"
 );

 const assetSize = size === 'sm' ? "text-xl" : size === 'md' ? "text-3xl" : "text-4xl";

 return (
 <div className={containerClasses}>
 {src && imageError !== src ? (
 <img 
 src={src} 
 alt="Pet" 
 loading="eager"
 decoding="async"
 className="w-full h-full object-contain p-1" 
 referrerPolicy="no-referrer" 
 onError={() => setImageError(src)}
 />
 ) : (
 <span className={assetSize}>{emoji || '🐾'}</span>
 )}
 
 {currentAccessory && currentAccessory.id !== 'none' && currentAccessory.imageUrl && (
 <img 
 src={currentAccessory.imageUrl} 
 alt="Accessory" 
 loading="eager"
 decoding="async"
 className={cn(
 "absolute pointer-events-none object-contain",
 currentAccessory.id.includes('hat') ? "top-[-10%] left-1/2 -translate-x-1/2 w-1/2 h-1/2" :
 currentAccessory.id.includes('glasses') ? "top-[15%] left-1/2 -translate-x-1/2 w-1/2 h-1/2" :
 "bottom-[10%] left-1/2 -translate-x-1/2 w-1/3 h-1/3"
 )}
 referrerPolicy="no-referrer"
 />
 )}
 </div>
 );
 };

 return (
 <div className={cn(
 "flex flex-col h-full w-full relative",
 "bg-transparent"
 )}>
 {/* Remove the dark forced backgrounds */}

 {/* Header */}
        <div className="p-3 lg:p-4 flex items-center justify-between relative z-10 border border-slate-200/60 dark:border-white/5 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md rounded-2xl mb-2 shadow-sm">
          <div className="flex items-center gap-3">
            {renderAvatar('md') || (
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 shrink-0">
                <Sparkles size={20} className="animate-pulse" />
              </div>
            )}
            <div>
              <h3 className="font-black text-sm tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
                {assistantName}
              </h3>
              <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 dark:bg-indigo-500/20 px-2 py-0.5 rounded-full border border-indigo-500/20 shadow-sm flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  ⚡ {activeAiModel.replace('gemini-', 'Gemini ').replace('-flash', ' Flash').replace('-pro', ' Pro')}
                </span>
                {currentBg !== null && (() => {
                  const trendInfo = getTrendInfo(currentTrend, t);
                  return (
                    <span 
                      className="text-[10px] font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded-full border border-slate-200/80 dark:border-slate-700/60 flex items-center gap-1.5"
                      title={trendInfo.label ? `${currentBg} mg/dL • ${trendInfo.label}` : `${currentBg} mg/dL`}
                    >
                      <span className={cn(
                        "w-1.5 h-1.5 rounded-full",
                        currentBg < 70 ? "bg-rose-500 animate-ping" : currentBg > 180 ? "bg-amber-500" : "bg-emerald-500"
                      )} />
                      <span>{currentBg} mg/dL</span>
                      {currentTrend && (
                        <span className="font-extrabold text-xs text-indigo-600 dark:text-indigo-400">
                          {trendInfo.arrow}
                        </span>
                      )}
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => setVoiceEnabled(!voiceEnabled)}
              className={cn(
                "p-2.5 rounded-xl transition-all",
                voiceEnabled 
                  ? "bg-accent-500 text-white shadow-md shadow-accent-500/20" 
                  : "bg-slate-400/10 dark:bg-slate-800/50 text-slate-500 hover:bg-slate-400/20"
              )}
              title={voiceEnabled ? i18n.t('auto.wycisz_glos', { defaultValue: "Wycisz głos" }) : i18n.t('auto.wlacz_glos', { defaultValue: "Włącz głos" })}
            >
              {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
            <button 
              onClick={clearChat}
              className="p-2.5 rounded-xl transition-all bg-slate-400/10 dark:bg-slate-800/50 hover:bg-rose-500/10 text-slate-500 hover:text-rose-500"
              title={t('auto.wyczyść_historię', { defaultValue: "Wyczyść historię" })}
            >
              <Trash2 size={18} />
            </button>
            {onClose && (
              <button 
                onClick={() => {
                  Haptics.light();
                  onClose();
                }}
                className="p-2.5 rounded-xl transition-all bg-slate-400/10 dark:bg-slate-800/50 hover:bg-slate-400/20 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                title={i18n.t('auto.zamknij', { defaultValue: "Zamknij" })}
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Medical & Privacy Educational Disclaimer */}
        <div className="px-3 py-1.5 mb-2 rounded-xl bg-slate-500/5 dark:bg-white/5 border border-slate-200/50 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="text-amber-500 font-bold">ℹ️</span>
            <span>
              {isChild 
                ? t('assistant.child_disclaimer', {
                    defaultValue: 'Tryb bezpieczny dla dzieci: Aplikacja nie doradza dawek ani leków. Zawsze pytaj rodziców, opiekuna lub lekarza!'
                  })
                : t('assistant.disclaimer_short', {
                    defaultValue: 'Charakter edukacyjny: AI nie dobiera dawek leków ani nie zastępuje lekarza diabetologa.'
                  })}
            </span>
          </div>
          <span className="text-[9px] opacity-75 hidden sm:inline">Google Gemini API</span>
        </div>

        {/* Messages */}
 <div 
 ref={scrollRef}
 className={cn(
 "flex-1 overflow-y-auto px-4 md:px-8 py-2 space-y-6 relative z-10 no-scrollbar pb-10"
 )}
 >
 <AnimatePresence initial={false}>
 {messages.map((message) => {
 const msgText = message.text || (message as any).content || "";
 const isUser = message.role === 'user';
 return (
 <motion.div
 key={`msg-${message.id}-${message.timestamp}`}
 initial={{ opacity: 0, y: 10 }}
 animate={{ opacity: 1, y: 0 }}
 className={cn(
 "flex gap-4",
 isUser ? "flex-row-reverse" : "flex-row"
 )}
 >
 <div className="shrink-0 pt-1">
 {isUser ? (
 <div className={cn(
 "w-10 h-10 rounded-full flex items-center justify-center",
 "bg-slate-100 dark:bg-slate-800 text-slate-500"
 )}>
 <User size={18} />
 </div>
 ) : (
 renderAvatar('sm')
 )}
 </div>
 
 <div className={cn(
 "max-w-[85%] py-2",
 isUser 
 ? "px-5 py-3 bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 rounded-3xl"
 : "text-slate-800 dark:text-slate-100"
 )}>
 <div 
 className={cn(
 "text-base md:text-lg leading-relaxed prose prose-base max-w-none dark:prose-invert",
 isUser ? "[&_p]:text-slate-900 dark:[&_p]:text-slate-100" : "dark:prose-invert",
 !isChild && "font-sans"
 )}
 dangerouslySetInnerHTML={{ __html: msgText }}
 />
 
 {message.appAction && (
 <button
 onClick={() => {
 const target = message.appAction.target || message.appAction.value || message.appAction.tab || (message.appAction.action !== 'navigate' ? message.appAction.action : 'meal');
 if (message.appAction.action === 'navigate' || target) {
 window.dispatchEvent(new CustomEvent('ai_app_action', { detail: { action: 'navigate', target } }));
 window.dispatchEvent(new CustomEvent('changeTab', { detail: target }));
 } else {
 window.dispatchEvent(new CustomEvent('ai_app_action', { detail: message.appAction }));
 }
 }}
 className={cn(
 "mt-3 flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
 "bg-indigo-500 hover:bg-indigo-600 text-white shadow-md active:scale-95"
 )}
 >
 {t('auto.przejdz_do', { defaultValue: 'Przejdź do:' })}{' '}
 {(() => {
 const raw = String(message.appAction.target || message.appAction.value || message.appAction.tab || (message.appAction.action !== 'navigate' ? message.appAction.action : 'meal')).toLowerCase();
 if (raw === 'meal' || raw === 'plate' || raw === 'talerz') return t('nav.plate', { defaultValue: 'Talerz' });
 if (raw === 'dashboard' || raw === 'pulpit') return t('nav.dashboard', { defaultValue: 'Pulpit' });
 if (raw === 'chart' || raw === 'wykres') return t('nav.chart', { defaultValue: 'Wykres' });
 if (raw === 'database' || raw === 'baza') return t('nav.database', { defaultValue: 'Baza Produktów' });
 if (raw === 'ai' || raw === 'glikosense') return t('nav.glikosense', { defaultValue: 'GlikoSense' });
 if (raw === 'profile' || raw === 'profil') return t('nav.profile', { defaultValue: 'Profil' });
 if (raw === 'history' || raw === 'historia') return t('nav.history', { defaultValue: 'Historia' });
 if (raw === 'navigate') return t('nav.plate', { defaultValue: 'Talerz' });
 return raw;
 })()}
 <ArrowRight size={14} />
 </button>
 )}
 <div className={cn(
 "flex items-center gap-2 mt-4",
 message.role === 'user' ? "justify-end" : "justify-start"
 )}>
 {message.role === 'model' && (
 isChild ? <Sparkles size={10} className="text-amber-400 animate-pulse" /> : <Zap size={10} className="text-accent-400" />
 )}
 <p className={cn(
 "text-[9px] opacity-40 font-black uppercase tracking-widest",
 !isChild && "font-mono opacity-60"
 )}>
 {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: !isChild ? '2-digit' : undefined })}
 </p>
 </div>
 </div>
 </motion.div>
 );
 })}
 </AnimatePresence>
 
 {isTyping && (
 <div className="flex gap-4">
 <div className="shrink-0 pt-1">
 {renderAvatar('sm')}
 </div>
 <div className={cn(
 "flex gap-2 p-4 items-center"
 )}>
 <motion.div animate={{ scale: [1, 1.3, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1 }} className={cn("w-2 h-2 rounded-full", isChild ? "bg-slate-400" : "bg-slate-500")} />
 <motion.div animate={{ scale: [1, 1.3, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.2 }} className={cn("w-2 h-2 rounded-full", isChild ? "bg-slate-400" : "bg-slate-500")} />
 <motion.div animate={{ scale: [1, 1.3, 1], opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1, delay: 0.4 }} className={cn("w-2 h-2 rounded-full", isChild ? "bg-slate-400" : "bg-slate-500")} />
 </div>
 </div>
 )}
 </div>

 {/* Input Section */}
 <div className={cn(
 "p-4 lg:p-6 relative z-10 pb-[100px]",
 "bg-transparent" 
 )}>
 <div className="flex gap-2 overflow-x-auto pb-4 no-scrollbar">
 {suggestions.map((s, i) => (
 <button
 key={`suggestion-${i}`}
 onClick={() => handleSend(s)}
 className={cn(
 "whitespace-nowrap px-4 py-3 rounded-full text-[10px] uppercase tracking-wider flex items-center gap-2 shrink-0 transition-all",
 "bg-white/80 dark:bg-slate-800/80 backdrop-blur-md text-slate-700 dark:text-slate-200 font-black hover:bg-white dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800"
 )}
 >
 {isChild ? <Lightbulb size={12} className="text-amber-500" /> : <Activity size={12} className="text-accent-400" />}
 {s}
 </button>
 ))}
 </div>

 <div className="flex gap-3 mt-2">
 <button
 onClick={toggleListening}
 className={cn(
 "w-14 h-14 rounded-full flex items-center justify-center transition-all shrink-0 border",
 isListening 
 ? "bg-rose-50 text-rose-500 animate-pulse border-rose-200" 
 : "bg-white/80 backdrop-blur-md dark:bg-slate-800/80 text-slate-500 active:scale-95 border-slate-100 dark:border-slate-800"
 )}
 title={t('auto.wybieranie_głosowe', { defaultValue: i18n.t('auto.wybieranie_glosowe', { defaultValue: "Wybieranie głosowe" }) })}
 >
 <Mic size={24} />
 </button>
 <div className="flex-1 relative">
 <input
 type="text"
 value={input}
 onChange={(e) => setInput(e.target.value)}
 onKeyDown={(e) => e.key === 'Enter' && handleSend()}
 placeholder={isListening ? i18n.t('auto.slucham_cie', { defaultValue: i18n.t('auto.slucham_cie', { defaultValue: "Słucham Cię..." }) }) : (isChild ? i18n.t('auto.napisz_cos', { defaultValue: i18n.t('auto.napisz_cos', { defaultValue: "Napisz coś..." }) }) : i18n.t('auto.wprowadz_polecenie', { defaultValue: i18n.t('auto.wprowadz_polecenie', { defaultValue: "Wprowadź polecenie..." }) }))}
 className={cn(
 "w-full rounded-full py-4 px-6 text-base md:text-lg transition-all outline-none border",
 "bg-white/80 dark:bg-slate-800/80 backdrop-blur-md focus:bg-white dark:focus:bg-slate-800 text-slate-900 dark:text-white border-slate-100 dark:border-slate-800 focus:border-accent-500/50",
 isListening && "bg-rose-50 border-rose-400 text-rose-600 placeholder:text-rose-400"
 )}
 />
 </div>
 <button
 onClick={() => handleSend()}
 disabled={!input.trim() || isTyping}
 className={cn(
 "w-14 h-14 rounded-full flex items-center justify-center transition-all active:scale-95 shrink-0 border",
 input.trim() && !isTyping 
 ? "bg-accent-500 text-white shadow-accent-500/20 border-accent-500" 
 : "bg-white/80 backdrop-blur-md dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 border-slate-100 dark:border-slate-800"
 )}
 >
 <Send size={20} />
 </button>
 </div>
 <p className="text-[10px] text-center text-slate-400 dark:text-slate-500 mt-2 font-medium">
 ⚠️ {t('ai_medical_disclaimer_short', { defaultValue: 'AI może popełniać błędy. Decyzje o dawkach i terapii zawsze konsultuj z lekarzem.' })}
 </p>
 </div>
 
      {/* Custom In-App Modal do czyszczenia czatu */}
      <AnimatePresence>
        {showClearConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2.5rem] p-6 shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col items-center text-center overflow-hidden"
            >
              <div className="w-14 h-14 rounded-2xl bg-rose-500/10 dark:bg-rose-500/20 text-rose-500 flex items-center justify-center mb-4 shadow-sm">
                <Trash2 size={26} />
              </div>
              <h3 className="font-black text-base text-slate-900 dark:text-white mb-1.5">
                {t('auto.wyczyscic_historie_rozmowy', { defaultValue: "Wyczyścić historię rozmowy?" })}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-6 max-w-[260px] leading-relaxed">
                {t('auto.wszystkie_wiadomosci_zostana_usuniete', { defaultValue: "Wszystkie dotychczasowe wiadomości z asystentem zostaną bezpowrotnie usunięte." })}
              </p>

              <div className="flex gap-2.5 w-full">
                <button
                  onClick={() => setShowClearConfirm(false)}
                  className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-black text-xs uppercase tracking-wider hover:bg-slate-200 dark:hover:bg-slate-700 transition-all active:scale-95 cursor-pointer"
                >
                  {t('auto.anuluj', { defaultValue: "Anuluj" })}
                </button>
                <button
                  onClick={handleConfirmClear}
                  className="flex-1 py-3 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-rose-500/25 transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 size={14} />
                  {t('auto.wyczysc', { defaultValue: "Wyczyść" })}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
 );
}

