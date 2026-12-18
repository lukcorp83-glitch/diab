import { Haptics } from '../lib/haptics';
import { safeJsonParse } from '../lib/utils';
import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import { 
 Send, 
 MessageCircle, 
 Sparkles, 
 User, 
 Bot, 
 Trash2, 
 ChevronRight,
 Heart,
 Lightbulb,
 Zap,
 PawPrint,
 Mic,
 MicOff,
 Volume2,
 VolumeX,
 ArrowRight
} from 'lucide-react';
import { geminiService, getLastAiModel, formatGeminiModelName } from '../services/gemini';
import { cn } from '../lib/utils';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Virtuoso } from 'react-virtuoso';
import GlikoPetAvatar from './GlikoPetAvatar';
import { addAiItemToPlate } from '../stores/useMealPlateStore';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

interface Message {
 id: string;
 role: 'user' | 'model';
 text: string;
 timestamp: number;
 appAction?: any;
}

export default function GlikoChat({ petData, settings }: { petData: any, settings?: any }) {
 const { t } = useTranslation();
 const isKidMode = settings?.childMode ?? true;
  const [activeAiModel, setActiveAiModel] = useState(() => getLastAiModel());

  useEffect(() => {
    const handleModelUsed = (e: any) => {
      if (e.detail?.model) {
        setActiveAiModel(e.detail.model);
      }
    };
    window.addEventListener('glikocontrol_ai_model_used', handleModelUsed);
    return () => window.removeEventListener('glikocontrol_ai_model_used', handleModelUsed);
  }, []);
 const [isListening, setIsListening] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
 const [isSpeaking, setIsSpeaking] = useState(false);
 const [voiceEnabled, setVoiceEnabled] = useState(() =>
   safeJsonParse<boolean>(localStorage.getItem('gliko_voice_enabled'), true)
 );
 const [imageError, setImageError] = useState<string | null>(null);
 const recognitionRef = useRef<any>(null);

 useEffect(() => {
 localStorage.setItem('gliko_voice_enabled', JSON.stringify(voiceEnabled));
 if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
 const SpeechRecAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
 recognitionRef.current = new SpeechRecAPI();
 recognitionRef.current.continuous = false;
 recognitionRef.current.lang = 'pl-PL';
 
 recognitionRef.current.onresult = (event: any) => {
 const transcript = event.results[0][0].transcript;
 setInput(transcript);
 setIsListening(false);
 setTimeout(() => {
 handleSend(transcript);
 }, 500);
 };

 recognitionRef.current.onerror = (event: any) => {
 console.error('Speech recognition error:', event.error);
 setIsListening(false);
 if (event.error === 'not-allowed') {
 import('react-hot-toast').then(({ toast }) => {
 toast.error(i18n.t('auto.blad_mikrofonu_uprawnienia', { defaultValue: "Brak uprawnień. Zezwól na użycie mikrofonu." }));
 });
 }
 };

 recognitionRef.current.onend = () => {
 setIsListening(false);
 };
 }
 }, [voiceEnabled]);

 const toggleListening = async () => {
 if (isListening) {
 if (!Capacitor.isNativePlatform()) {
 try {
 recognitionRef.current?.stop();
 } catch (e) {}
 }
 setIsListening(false);
 } else {
 if (Capacitor.isNativePlatform()) {
 try {
 const permStatus = await SpeechRecognition.checkPermissions();
 if (permStatus.speechRecognition !== 'granted') {
 const reqStatus = await SpeechRecognition.requestPermissions();
 if (reqStatus.speechRecognition !== 'granted') {
 import('react-hot-toast').then(({ toast }) => {
 toast.error('Brak uprawnień do mikrofonu! Zezwól w ustawieniach Androida.');
 });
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
 import('react-hot-toast').then(({ toast }) => {
 toast.error('Nie udało się uruchomić mikrofonu natywnego.');
 });
 return;
 }
 }
 
 if (!recognitionRef.current) {
 import('react-hot-toast').then(({ toast }) => {
 toast.error(i18n.t('auto.rozpoznawanie_mowy_nieobsługiwane', { defaultValue: "Rozpoznawanie mowy nie jest obsługiwane." }));
 });
 return;
 }
 
 try {
 setInput('');
 recognitionRef.current.start();
 setIsListening(true);
 } catch (e) {
 console.error(e);
 setIsListening(false);
 }
 }
 };

 const speak = (text: string) => {
 if (!voiceEnabled || !window.speechSynthesis) return;
 
 // Clean up text: remove asterisks for smoother reading
 const cleanText = text.replace(/\*/g, '');
 
 // Stop any current speech
 window.speechSynthesis.cancel();
 
 const utterance = new SpeechSynthesisUtterance(cleanText);
 utterance.lang = i18n.language.startsWith('en') ? 'en-US' : 'pl-PL';
 utterance.rate = 1.1; // Slightly faster and more energetic
 utterance.pitch = 1.2; // Higher pitch for a "pet" voice
 
 utterance.onstart = () => setIsSpeaking(true);
 utterance.onend = () => setIsSpeaking(false);
 utterance.onerror = () => setIsSpeaking(false);
 
 window.speechSynthesis.speak(utterance);
 };

 const toggleVoice = () => {
 const newValue = !voiceEnabled;
 setVoiceEnabled(newValue);
 if (!newValue && window.speechSynthesis) {
 window.speechSynthesis.cancel();
 setIsSpeaking(false);
 }
 };

 const renderPetAvatar = (size: 'sm' | 'md' | 'lg' = 'md') => {
 if (!isKidMode) {
 const containerClasses = cn(
 "relative rounded-2xl flex items-center justify-center shadow-sm overflow-hidden",
 size === 'sm' ? "w-10 h-10" : size === 'md' ? "w-12 h-12 md:w-14 md:h-14" : "w-20 h-20"
 );
 return (
 <div
   className={containerClasses}
   style={{ backgroundColor: 'color-mix(in srgb, var(--app-accent-600, #4f46e5) 86%, #0f172a)' }}
 >
 <Bot size={size === 'sm' ? 20 : size === 'md' ? 24 : 36} className="text-white" />
 </div>
 );
 }
 const containerClasses = cn(
 "relative bg-white/95 dark:bg-slate-800 rounded-2xl flex items-center justify-center shadow-sm overflow-hidden border border-slate-200/60 dark:border-white/10",
 size === 'sm' ? "w-10 h-10" : size === 'md' ? "w-14 h-14 md:w-16 md:h-16" : "w-20 h-20"
 );

 return (
   <div className={containerClasses}>
     <GlikoPetAvatar
       mood="idle"
       level={petData?.level || 1}
       colorId={petData?.colorId || 'accent'}
       auraId={petData?.auraId || 'none'}
       accessoryId={petData?.currentAccessory || 'none'}
       size={size === 'sm' ? 38 : size === 'md' ? 54 : 76}
     />
   </div>
 );
 };
 const [messages, setMessages] = useState<Message[]>(() => {
 const defaultMessages: Message[] = [
 {
 id: 'initial',
 role: 'model',
 text: !isKidMode ? i18n.t('auto.witaj_w_czym_moge_ci_pomoc_w_a', { defaultValue: i18n.t('auto.witaj_w_czym_moge_ci_pomo', { defaultValue: "Witaj, w czym mogę Ci pomóc w analizie Twojej glikemii?" }) }) : `Cześć! Jestem ${petData?.name || 'Gliko'} 🦊 Chętnie pomogę Ci z quizami, ogrodem albo po prostu dotrzymam towarzystwa w każdej chwili! ✨`,
 timestamp: Date.now()
 }
 ];
 return safeJsonParse<Message[]>(localStorage.getItem('gliko_chat_history'), defaultMessages);
 });
 const [input, setInput] = useState('');
 const [isTyping, setIsTyping] = useState(false);
 const virtuosoRef = useRef<any>(null);

 useEffect(() => {
 localStorage.setItem('gliko_chat_history', JSON.stringify(messages));
 }, [messages]);

 const handleSend = async (overrideInput?: string) => {
 const messageText = overrideInput || input;
 if (!messageText.trim() || isTyping) return;

 const userMessage: Message = {
 id: Date.now().toString(),
 role: 'user',
 text: messageText.trim(),
 timestamp: Date.now()
 };

 setMessages(prev => [...prev, userMessage]);
 setInput('');
 setIsTyping(true);

 try {
 // Prepare history for API (Gemini format)
 const history = messages.slice(-10).map(m => ({
 role: m.role,
 parts: [{ text: m.text }]
 }));

 const response = await geminiService.getGlikoChatResponse(messageText, history, petData, settings?.treatmentMode, settings?.childMode);
 
 let cleanResponse = response;
 const plateActionMatches = Array.from(response.matchAll(/<plate_action>([\s\S]*?)<\/plate_action>/g));
 
 for (const match of plateActionMatches) {
 try {
 const actionData = JSON.parse(match[1]);
 if (actionData.action === 'add' || actionData.item) {
 addAiItemToPlate(actionData);
 window.dispatchEvent(new CustomEvent('ai_plate_action', { detail: actionData }));
 }
 } catch (e) {
 console.error("GlikoChat Plate Action Error:", e);
 }
 }
 
 const appActionMatches = Array.from(response.matchAll(/<app_action>([\s\S]*?)<\/app_action>/g));
 let parsedAppAction = null;
 for (const match of appActionMatches) {
 try {
 parsedAppAction = JSON.parse(match[1]);
 } catch (e) {
 console.error("GlikoChat App Action Error:", e);
 }
 }
 
 if (plateActionMatches.length > 0) {
 cleanResponse = cleanResponse.replace(/<plate_action>[\s\S]*?<\/plate_action>/g, '').trim();
 }
 if (appActionMatches.length > 0) {
 cleanResponse = cleanResponse.replace(/<app_action>[\s\S]*?<\/app_action>/g, '').trim();
 }

 if (!cleanResponse || !cleanResponse.trim()) {
 cleanResponse = (plateActionMatches.length > 0 || appActionMatches.length > 0) 
 ? i18n.t('auto.gotowe_wykonalem_polecenie', { defaultValue: "Gotowe! Wykonałem Twoje polecenie. ✨" })
 : i18n.t('auto.zrobione_odpowiedz', { defaultValue: "Zrobione! ✨" });
 }

 const modelMessage: Message = {
 id: (Date.now() + 1).toString(),
 role: 'model',
 text: cleanResponse,
 timestamp: Date.now(),
 appAction: parsedAppAction
 };

 setMessages(prev => [...prev, modelMessage]);
 
 // Speak the response if voice is enabled
 speak(cleanResponse);
 } catch (error) {
 console.error("Chat Error:", error);
 } finally {
 setIsTyping(false);
 }
 };

  const handleConfirmClear = () => {
    setShowClearConfirm(false);
    Haptics.medium();
    const initialMessage: Message = {
      id: 'initial-' + Date.now(),
      role: 'model',
      text: !isKidMode 
        ? i18n.t('auto.wyczyscilem_rozmowe_w_czym_mog', { defaultValue: "Wyczyściłem rozmowę. W czym mogę pomóc?" }) 
        : i18n.t('auto.czesc_znowu_o_czym_chcesz_tera', { defaultValue: "Cześć znowu! ✨ O czym chcesz teraz pogadać?" }),
      timestamp: Date.now()
    };
    setMessages([initialMessage]);
    localStorage.removeItem('gliko_chat_history');
    toast.success(t('auto.rozmowa_wyczyszczona', { defaultValue: "Rozmowa została wyczyszczona" }));
  };

  const clearChat = () => {
    Haptics.light();
    setShowClearConfirm(true);
  };

 const suggestions = [
 "Co to jest insulina?",
 i18n.t('auto.opowiedz_mi_zart', { defaultValue: i18n.t('auto.opowiedz_mi_zart', { defaultValue: "Opowiedz mi żart!" }) }),
 i18n.t('auto.jak_dbac_o_poziom_cukru', { defaultValue: i18n.t('auto.jak_dbac_o_poziom_cukru', { defaultValue: "Jak dbać o poziom cukru?" }) }),
 i18n.t('auto.pobawmy_sie', { defaultValue: i18n.t('auto.pobawmy_sie', { defaultValue: "Pobawmy się!" }) }),
 i18n.t('auto.dlaczego_jestem_zmeczony', { defaultValue: i18n.t('auto.dlaczego_jestem_zmeczony', { defaultValue: "Dlaczego jestem zmęczony?" }) })
 ];

 return (
 <div className="flex flex-col h-[calc(100dvh-140px)] landscape:h-[calc(100dvh-80px)] md:h-[75dvh] w-full max-w-4xl mx-auto bg-white/95 dark:bg-slate-900/75 rounded-[2rem] md:rounded-[2.5rem] shadow-[0_12px_28px_-10px_rgba(15,23,42,0.14)] dark:shadow-[0_14px_30px_-10px_rgba(0,0,0,0.62)] overflow-hidden border border-slate-200/60 dark:border-white/[0.07]">
 {/* Header */}
 <div className="p-3 landscape:py-2 md:p-5 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/60 dark:border-white/[0.07] text-slate-800 dark:text-white flex items-center justify-between relative shrink-0">
 <div className="flex items-center gap-3 landscape:gap-2 relative z-10">
          <div className="landscape:hidden">{renderPetAvatar('md')}</div>
          <div className="hidden landscape:block">{renderPetAvatar('sm')}</div>
          <div>
            <h2 className="text-lg landscape:text-base md:text-xl font-black flex items-center gap-2 tracking-tight">
              {(!isKidMode) ? t('auto.asystent_medyczny_ai', { defaultValue: 'Inteligentny Asystent AI' }) : (petData?.name || 'Gliko')}
              <Sparkles size={15} className="text-accent-500" />
            </h2>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                ⚡ {formatGeminiModelName(activeAiModel)}
              </span>
            </div>
          </div>
 </div>
 <div className="flex items-center gap-2">
 <button 
 onClick={toggleVoice}
 className="p-2.5 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 rounded-2xl transition-all text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/[0.06] glass-target cursor-pointer"
 title={voiceEnabled ? i18n.t('auto.wycisz_glos', { defaultValue: i18n.t('auto.wycisz_glos', { defaultValue: "Wycisz głos" }) }) : i18n.t('auto.wlacz_glos', { defaultValue: i18n.t('auto.wlacz_glos', { defaultValue: "Włącz głos" }) })}
 >
 {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
 </button>
 <button 
 onClick={clearChat}
 className="p-2.5 hover:bg-rose-500/10 rounded-2xl transition-all text-slate-600 hover:text-rose-500 dark:text-slate-300 dark:hover:text-rose-400 bg-slate-100 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/[0.06] glass-target cursor-pointer"
 title={t('auto.wyczyść_rozmowę', { defaultValue: i18n.t('auto.wyczysc_rozmowe', { defaultValue: "Wyczyść rozmowę" }) })}
 >
 <Trash2 size={18} />
 </button>
 </div>
 </div>

 {/* Messages */}
 <Virtuoso
 ref={virtuosoRef}
 className="flex-1 bg-transparent scroll-smooth"
 data={messages}
 initialTopMostItemIndex={messages.length - 1}
 followOutput="smooth"
 itemContent={(index, message) => {
 const isLatest = index >= messages.length - 2;
 return (
 <div className="px-4 md:px-6 py-3">
 <motion.div
 key={`chat-${message.id}-${message.timestamp}`}
 initial={isLatest ? { opacity: 0, y: 30, scale: 0.9 } : false}
 animate={{ opacity: 1, y: 0, scale: 1 }}
 className={cn(
 "flex items-end gap-3",
 message.role === 'user' ? "flex-row-reverse" : "flex-row"
 )}
 >
 <div className={cn(
 "shrink-0 transform transition-transform hover:scale-110",
 message.role === 'user' ? "" : ""
 )}>
 {message.role === 'user' ? (
 <div
   className="w-10 h-10 rounded-2xl flex items-center justify-center text-white rounded-br-none shadow-sm"
   style={{ backgroundColor: 'color-mix(in srgb, var(--app-accent-600, #4f46e5) 86%, #0f172a)' }}
 >
 <User size={20} />
 </div>
 ) : (
 renderPetAvatar('sm')
 )}
 </div>
 
 <div className={cn(
 "max-w-[85%] md:max-w-[75%] rounded-[1.75rem] px-5 py-4 border",
 message.role === 'user' 
 ? "bg-accent-50/85 dark:bg-accent-950/40 text-slate-800 dark:text-white border-accent-200/70 dark:border-accent-500/25 shadow-sm rounded-tr-sm" 
 : "bg-white/95 dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 border-slate-200/70 dark:border-white/[0.08] shadow-[0_8px_22px_-10px_rgba(15,23,42,0.14)] dark:shadow-[0_10px_24px_-10px_rgba(0,0,0,0.6)] rounded-tl-sm font-medium"
 )}>
 <p className="text-sm md:text-base leading-relaxed whitespace-pre-wrap">{message.text}</p>
 {message.appAction && message.appAction.action && (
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
 "mt-3 flex items-center justify-between w-full px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all",
 "bg-indigo-500 hover:bg-indigo-600 text-white shadow-md active:scale-95"
 )}
 >
 <span>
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
 if (raw === 'games' || raw === 'gry') return t('nav.games', { defaultValue: 'Gry' });
 if (raw === 'navigate') return t('nav.plate', { defaultValue: 'Talerz' });
 return raw;
 })()}
 </span>
 <ArrowRight size={14} />
 </button>
 )}
 <div className={cn(
 "flex items-center gap-2 mt-2",
 message.role === 'user' ? "justify-end" : "justify-start"
 )}>
 {message.role === 'model' && <Heart size={10} className="text-pink-500 fill-pink-500" />}
 <span className="text-[9px] opacity-40 font-bold uppercase tracking-wider">
 {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
 </span>
 </div>
 </div>
 </motion.div>
 </div>
 );
 }}
 components={{
 Footer: () => (
 isTyping ? (
 <div className="px-4 md:px-6 pb-6 pt-3">
 <motion.div 
 initial={{ opacity: 0, scale: 0.8 }}
 animate={{ opacity: 1, scale: 1 }}
 className="flex items-center gap-3 text-pink-500 ml-13"
 >
 <div className="flex gap-1.5 p-3 bg-white dark:bg-slate-800 rounded-full shadow-sm">
 <motion.span animate={{ scale: [1, 1.5, 1] }} transition={{ repeat: Infinity, duration: 0.6 }} className="w-1.5 h-1.5 bg-current rounded-full" />
 <motion.span animate={{ scale: [1, 1.5, 1] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }} className="w-1.5 h-1.5 bg-current rounded-full" />
 <motion.span animate={{ scale: [1, 1.5, 1] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }} className="w-1.5 h-1.5 bg-current rounded-full" />
 </div>
 <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">{!isKidMode ? i18n.t('auto.analizuje', { defaultValue: i18n.t('auto.analizuje', { defaultValue: "Analizuję..." }) }) : (petData?.name || 'Gliko') + i18n.t('auto.mysli', { defaultValue: i18n.t('auto.mysli', { defaultValue: "myśli..." }) })}</span>
 </motion.div>
 </div>
 ) : <div className="h-6" />
 ),
 Header: () => <div className="h-6" />
 }}
 />

 {/* Input */}
 <div className="p-3 landscape:py-2 md:p-5 border-t border-slate-200/60 dark:border-white/[0.07] bg-white/90 dark:bg-slate-950/90 backdrop-blur-md shrink-0">
 {/* Quick Suggestions container */}
 <div className="flex gap-2 overflow-x-auto pb-4 mb-2 landscape:pb-2 landscape:mb-0 no-scrollbar">
 {suggestions.map((s, i) => (
 <motion.button
 key={`typing-${i}`}
 whileHover={{ scale: 1.05 }}
 whileTap={{ scale: 0.95 }}
 onClick={() => setInput(s)}
 className="whitespace-nowrap px-3.5 py-2 bg-indigo-500/10 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 rounded-2xl text-[10px] font-black uppercase tracking-wider hover:bg-indigo-500/15 dark:hover:bg-indigo-500/25 transition-all border border-indigo-500/20 flex items-center gap-2 shrink-0 cursor-pointer glass-target"
 >
 <Lightbulb size={12} className="text-yellow-500" /> {s}
 </motion.button>
 ))}
 </div>

 <div className="flex gap-3 landscape:gap-2">
 <div className="flex-1 relative group flex gap-2">
 <button
 onClick={toggleListening}
 className={cn(
 "w-14 h-14 landscape:w-10 landscape:h-10 rounded-2xl flex items-center justify-center transition-all shadow-md active:scale-95 group shrink-0",
 isListening 
 ? "bg-rose-500 text-white animate-pulse" 
 : "bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-indigo-500"
 )}
 title={t('auto.rozmowa_głosowa', { defaultValue: i18n.t('auto.rozmowa_glosowa', { defaultValue: "Rozmowa głosowa" }) })}
 >
 {isListening ? <Mic size={24} className="landscape:w-5 landscape:h-5" /> : <Mic size={24} className="landscape:w-5 landscape:h-5" />}
 </button>
 <input
 type="text"
 value={input}
 onChange={(e) => setInput(e.target.value)}
 onKeyDown={(e) => e.key === 'Enter' && handleSend()}
 placeholder={isListening ? i18n.t('auto.slucham_cie', { defaultValue: i18n.t('auto.slucham_cie', { defaultValue: "Słucham Cię..." }) }) : "Zapytaj AI"}
 className={cn(
 "w-full bg-slate-100/90 dark:bg-white/[0.06] border border-transparent focus:border-indigo-400 rounded-[1.5rem] py-4 landscape:py-2 pl-5 pr-5 text-sm focus:ring-0 transition-all dark:text-white font-medium placeholder:italic",
 isListening && "border-rose-400 placeholder-rose-400"
 )}
 />
 </div>
 <button
 onClick={() => handleSend()}
 disabled={!input.trim() || isTyping}
 className={cn(
 "w-14 h-14 landscape:w-10 landscape:h-10 rounded-[1.25rem] flex items-center justify-center transition-all shadow-md active:scale-95 group cursor-pointer",
 input.trim() && !isTyping 
 ? "text-white" 
 : "bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-700 cursor-not-allowed shadow-none"
 )}
 style={
   input.trim() && !isTyping
     ? { backgroundColor: 'color-mix(in srgb, var(--app-accent-600, #4f46e5) 86%, #0f172a)' }
     : undefined
 }
 >
 <Send size={24} className={cn("transition-transform landscape:w-5 landscape:h-5", input.trim() && "group-hover:translate-x-1 group-hover:-translate-y-1")} />
 </button>
 </div>
 
 <div className="flex items-center justify-center gap-3 mt-4 landscape:hidden">
 <div className="h-px bg-slate-100 dark:bg-slate-800 flex-1" />
 <p className="text-[9px] text-slate-400 font-black uppercase tracking-[0.2em] whitespace-nowrap">
 
 {t('auto.zawsze_słuchaj_rodziców', { defaultValue: i18n.t('auto.zawsze_sluchaj_rodzicow', { defaultValue: "Zawsze słuchaj rodziców ✨" }) })}
 </p>
 <div className="h-px bg-slate-100 dark:bg-slate-800 flex-1" />
 </div>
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
                {t('auto.wyczyscic_historie_rozmowy', { defaultValue: "Wyczyścić rozmowę?" })}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-bold mb-6 max-w-[260px] leading-relaxed">
                {t('auto.wszystkie_wiadomosci_zostana_usuniete', { defaultValue: "Wszystkie dotychczasowe wiadomości zostaną bezpowrotnie usunięte." })}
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
