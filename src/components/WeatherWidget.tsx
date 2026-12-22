import i18n from '../i18n';
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CloudRain, Sun, Cloud, Thermometer, Wind, Droplets, AlertTriangle, CloudDrizzle, Snowflake, CloudLightning, CloudFog, CloudSnow, MapPin, RefreshCw } from 'lucide-react';
import { fetchCurrentWeather } from '../services/weatherService';
import { Haptics } from '../lib/haptics';
import { useTranslation } from "react-i18next";
import { toast } from "react-hot-toast";

export default function WeatherWidget({ compact = false, pill = false, tipsOnly = false }: { compact?: boolean, pill?: boolean, tipsOnly?: boolean }) {
 const { t } = useTranslation();
 const [weather, setWeather] = useState<any>(null);
 const [loadingLoc, setLoadingLoc] = useState(false);

 useEffect(() => {
 let mounted = true;
 const loadWeather = async () => {
 const data = await fetchCurrentWeather();
 if (mounted && data) {
 setWeather(data);
 }
 };
 loadWeather();
 return () => { mounted = false; };
 }, []);

 const handleRefreshLoc = () => {
 Haptics.light();
 setLoadingLoc(true);
 if ("geolocation" in navigator) {
 navigator.geolocation.getCurrentPosition(
 async (position) => {
 const data = await fetchCurrentWeather(position.coords.latitude, position.coords.longitude, true);
 if (data) setWeather(data);
 setLoadingLoc(false);
 },
 async (err) => {
 console.warn("Geolocation API error:", err);
 const data = await fetchCurrentWeather(undefined, undefined, true);
 if (data) setWeather(data);
 setLoadingLoc(false);
 },
 { enableHighAccuracy: false, timeout: 5000, maximumAge: 0 }
 );
 } else {
 fetchCurrentWeather(undefined, undefined, true).then(data => {
 if (data) setWeather(data);
 setLoadingLoc(false);
 });
 }
 };

 if (!weather) return null;

 const nowHour = new Date().getHours();
 const isMorning = nowHour >= 5 && nowHour < 15; // 5:00 do 14:59
 const isEvening = nowHour >= 17 || nowHour < 5; // 17:00 do 4:59 rano

 let alertColor = "text-slate-500 dark:text-slate-400";
 let alertBg = "bg-slate-100 dark:bg-slate-800/50";
 let alertText = "";
 let alertTitle = "Status pogody";
 let alertIcon = null;

 if (isMorning) {
 const todayMax = weather.todayMax !== undefined ? weather.todayMax : weather.temp;
 const todayMin = weather.todayMin !== undefined ? weather.todayMin : weather.temp;
 alertTitle = i18n.t('auto.prognoza_na_dzis_rano_mak', { defaultValue: "Prognoza na dziś (Rano) • maks. {{var0}}°C", var0: todayMax });
 
 if (todayMax >= 30) {
 alertColor = "text-rose-600 dark:text-rose-400";
 alertBg = "bg-rose-50/90 dark:bg-rose-500/15 border-0 shadow-xs";
 alertText = i18n.t('auto.dzis_zapowiadany_jest_upa', { defaultValue: "Dziś zapowiadany jest upał do {{var0}}°C! Uważaj rano i w południe – insulina może wchłaniać się znacznie szybciej, gwałtownie zwiększając ryzyko nagłej hipoglikemii i odwodnienia. Zabezpiecz peny/pompy przed słońcem!", var0: todayMax });
 alertIcon = <AlertTriangle size={14} className="text-rose-500 shrink-0" />;
 } else if (todayMin <= 0 || weather.temp <= 0) {
 alertColor = "text-sky-600 dark:text-sky-400";
 alertBg = "bg-sky-50/90 dark:bg-sky-500/15 border-0 shadow-xs";
 alertText = t('auto.weather_frost_morning', { min: Math.round(todayMin), temp: Math.round(weather.temp), defaultValue: `Mróz (min. ${Math.round(todayMin)}°C, teraz ${Math.round(weather.temp)}°C). Nie zostawiaj insuliny ani zapasów w aucie czy nieocieplonej torbie — poniżej 0°C może zamarznąć i utracić właściwości. Chroń sprzęt i częściej kontroluj odczyty.` });
 alertIcon = <Snowflake size={14} className="text-sky-500 shrink-0" />;
 } else if (todayMax >= 25) {
 alertColor = "text-orange-600 dark:text-orange-400";
 alertBg = "bg-orange-50/90 dark:bg-orange-500/15 border-0 shadow-xs";
 alertText = i18n.t('auto.dzis_cieply_dzien_do_var0', { defaultValue: "Dziś ciepły dzień (do {{var0}}°C). Wyższa temperatura może przyspieszyć działanie bolusów posiłkowych. Pamiętaj o piciu wody i miej przy sobie szybkie węglowodany.", var0: todayMax });
 alertIcon = <Thermometer size={14} className="text-orange-500 shrink-0" />;
 } else {
 alertText = i18n.t('auto.temperatura_umiarkowana_stabil', { defaultValue: i18n.t('auto.temperatura_umiarkowana_s', { defaultValue: "Temperatura umiarkowana, stabilne warunki pogodowe dla Twojej insuliny na resztę dnia." }) });
 alertIcon = <Sun size={14} className="text-indigo-400 shrink-0" />;
 }
 } else if (isEvening) {
 const tomorrowMax = weather.tomorrowMax !== undefined ? weather.tomorrowMax : weather.temp;
 const tomorrowMin = weather.tomorrowMin !== undefined ? weather.tomorrowMin : weather.temp;
 const tomorrowCond = weather.tomorrowCondition ? ` (${weather.tomorrowCondition.toLowerCase()})` : '';
 alertTitle = i18n.t('auto.prognoza_na_jutro_wieczor', { defaultValue: "Prognoza na jutro (Wieczór) • maks. {{var0}}°C", var0: tomorrowMax });

 if (tomorrowMax >= 30) {
 alertColor = "text-rose-600 dark:text-rose-400";
 alertBg = "bg-rose-50/90 dark:bg-rose-500/15 border-0 shadow-xs";
 alertText = t('auto.weather_heat_tomorrow_30', { max: tomorrowMax, cond: tomorrowCond, defaultValue: `Jutro prognozowany upał do ${tomorrowMax}°C${tomorrowCond}. Zabezpiecz zapas insuliny przed przegrzaniem i słońcem oraz zadbaj o nawodnienie.` });
 alertIcon = <AlertTriangle size={14} className="text-rose-500 shrink-0" />;
 } else if (tomorrowMin <= 0 || tomorrowMax <= 0) {
 alertColor = "text-sky-600 dark:text-sky-400";
 alertBg = "bg-sky-50/90 dark:bg-sky-500/15 border-0 shadow-xs";
 alertText = t('auto.weather_frost_evening', { min: Math.round(tomorrowMin), cond: tomorrowCond, defaultValue: `Jutro możliwy mróz (min. ${Math.round(tomorrowMin)}°C${tomorrowCond}). Nie zostawiaj zapasowych penów ani fiolek na zewnątrz, w aucie czy przy oknie — zamarznięta insulina traci skuteczność (sprawdź ją zgodnie z ulotką producenta).` });
 alertIcon = <Snowflake size={14} className="text-sky-500 shrink-0" />;
 } else if (tomorrowMax >= 25) {
 alertColor = "text-orange-600 dark:text-orange-400";
 alertBg = "bg-orange-50/90 dark:bg-orange-500/15 border-0 shadow-xs";
 alertText = t('auto.weather_heat_tomorrow_25', { max: tomorrowMax, cond: tomorrowCond, defaultValue: `Jutro cieplejszy dzień (do ${tomorrowMax}°C)${tomorrowCond}. Chroń sprzęt i insulinę przed słońcem podczas dłuższego przebywania na zewnątrz.` });
 alertIcon = <Thermometer size={14} className="text-orange-500 shrink-0" />;
 } else {
 alertText = i18n.t('auto.stabilne_warunki_na_jutro', { defaultValue: "Stabilne warunki na jutro (maks. {{var0}}°C){{var1}}. Brak przewidywanych anomalii wywołanych aurą pogodową.", var0: tomorrowMax, var1: tomorrowCond });
 alertIcon = <Cloud size={14} className="text-slate-400 shrink-0" />;
 }
 } else {
 // Popołudnie (15:00 - 16:59)
 alertTitle = i18n.t('auto.status_popoludniowy_aktua', { defaultValue: "Status popołudniowy • aktualnie {{var0}}°C", var0: weather.temp });
 if (weather.temp >= 30) {
 alertColor = "text-rose-600 dark:text-rose-400";
 alertBg = "bg-rose-50/90 dark:bg-rose-500/15 border-0 shadow-xs";
 alertText = i18n.t('auto.upal_trwa_var0_c_chron_wk', { defaultValue: "Upał trwa ({{var0}}°C). Chroń wkłucie i pompę przed słońcem. Przegrzany analog insuliny powyżej 30°C traci swoją aktywność biologiczną!", var0: weather.temp });
 alertIcon = <AlertTriangle size={14} className="text-rose-500 shrink-0" />;
 } else if (weather.temp <= 0) {
 alertColor = "text-sky-600 dark:text-sky-400";
 alertBg = "bg-sky-50/90 dark:bg-sky-500/15 border-0 shadow-xs";
 alertText = t('auto.weather_frost_afternoon', { temp: Math.round(weather.temp), defaultValue: `Temperatura wynosi ${Math.round(weather.temp)}°C (ryzyko zamarznięcia). Nie zostawiaj insuliny w aucie ani w torbie na mrozie — noś ją blisko ciała i chroń glukometr przed zimnem.` });
 alertIcon = <Snowflake size={14} className="text-sky-500 shrink-0" />;
 } else if (weather.temp >= 25) {
 alertColor = "text-orange-600 dark:text-orange-400";
 alertBg = "bg-orange-50/90 dark:bg-orange-500/15 border-0 shadow-xs";
 alertText = i18n.t('auto.cieplo_var0_c_utrzymuj_na', { defaultValue: "Ciepło ({{var0}}°C). Utrzymuj nawodnienie organizmu. Gęstsza krew z odwodnienia sztucznie zawyża wyniki poziomu glukozy.", var0: weather.temp });
 alertIcon = <Thermometer size={14} className="text-orange-500 shrink-0" />;
 } else {
 alertText = i18n.t('auto.warunki_stabilne_temperat', { defaultValue: "Warunki stabilne, temperatura wynosi {{var0}}°C. Brak aktywnych alertów ze strony GlikoSense.", var0: weather.temp });
 alertIcon = <Sun size={14} className="text-amber-400 shrink-0" />;
 }
 }

 const renderWeatherIcon = () => {
 const condition = (weather.condition || "").toLowerCase();
 
 if (condition.includes('sleet') || condition.includes(i18n.t('auto.snieg_z_deszczem', { defaultValue: i18n.t('auto.snieg_z_deszczem', { defaultValue: "śnieg z deszczem" }) }))) return <CloudDrizzle size={24} className="text-sky-300" />;
 if (condition.includes('drizzle') || condition.includes(i18n.t('auto.mzawka', { defaultValue: i18n.t('auto.mzawka', { defaultValue: "mżawka" }) }))) return <CloudDrizzle size={24} className="text-sky-400" />;
 if (condition.includes('thunder') || condition.includes('burza')) return <CloudLightning size={24} className="text-amber-500" />;
 if (condition.includes('snow') || condition.includes(i18n.t('auto.snieg', { defaultValue: i18n.t('auto.snieg', { defaultValue: "śnieg" }) }))) return <CloudSnow size={24} className="text-sky-300" />;
 if (condition.includes('fog') || condition.includes(i18n.t('auto.mgla', { defaultValue: i18n.t('auto.mgla', { defaultValue: "mgła" }) })) || condition.includes('mist')) return <CloudFog size={24} className="text-slate-400" />;
 if (condition.includes('rain') || condition.includes('deszcz')) return <CloudRain size={24} className="text-blue-500" />;
 if (condition.includes('cloud') || condition.includes('chmur') || condition.includes('pochmurnie') || condition.includes('overcast')) return <Cloud size={24} className="text-slate-400" />;
 
 if (condition.includes('clear') || condition.includes(i18n.t('auto.slonce', { defaultValue: i18n.t('auto.slonce', { defaultValue: "słońce" }) })) || condition.includes('jasno') || condition.includes('bezchmurnie') || condition.includes(i18n.t('auto.slonecznie', { defaultValue: i18n.t('auto.slonecznie', { defaultValue: "słonecznie" }) }))) return <Sun size={24} className="text-amber-400" />;
 
 // Default to sun if it's hot, cloud if cold, etc or just Sun
 if (weather.temp < 5) return <Snowflake size={24} className="text-sky-300" />;
 return <Sun size={24} className="text-amber-500" />;
 };

  if (pill) {
    if (!weather) return null;
    let colorClass = "text-sky-600 dark:text-sky-400";
    let bgClass = "bg-sky-500/10 border-sky-500/20 hover:bg-sky-500/20";
    let isBad = false;
    const condition = (weather.condition || "").toLowerCase();
    const hasStorm = condition.includes('thunder') || condition.includes('burza') || condition.includes('storm');
    
    if (weather.temp >= 30 || weather.temp <= -10 || hasStorm) {
      colorClass = "text-red-600 dark:text-red-400";
      bgClass = "bg-red-500/10 border-red-500/20 hover:bg-red-500/20";
      isBad = true;
    } else if (weather.temp >= 25 || weather.temp <= 0) {
      colorClass = "text-amber-600 dark:text-amber-400";
      bgClass = "bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20";
      isBad = true;
    }

 return (
      <div 
        onClick={() => {
          Haptics.light();
          if (alertText) {
            toast(alertText, { icon: alertIcon, duration: 6000 });
          }
        }}
        className={`relative shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-[1rem] border text-[11px] font-black uppercase tracking-widest cursor-pointer active:scale-95 transition-all shadow-sm group ${bgClass} ${colorClass}`}
      >
        <span className={`scale-75 origin-center ${isBad ? '[&>svg]:!text-current' : ''}`}>{renderWeatherIcon()}</span>
        {Math.round(weather.temp)}°
        
        {/* Wskaźnik klikalności (pulsująca kropka) */}
        {alertText && (
          <div className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-current opacity-90 border-[1.5px] border-white dark:border-slate-900"></span>
          </div>
        )}
      </div>
    );
  }

  if (tipsOnly) {
    if (!weather) {
      return (
        <div className="w-[164px] h-[84px] shrink-0 snap-start p-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/75 flex flex-col justify-between">
          <div className="flex items-center gap-1.5">
            <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              {alertIcon}
            </span>
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 truncate">
              {i18n.t('auto.wskazowka', { defaultValue: 'Wskazówka' })}
            </span>
          </div>
          <p className="text-[10px] font-bold text-slate-400 leading-tight">
            Pobieranie pogody...
          </p>
        </div>
      );
    }

    const tipText =
      weather.temp >= 30
        ? i18n.t('auto.upal_insulina_szybciej_sie_wch', { defaultValue: "Upał: insulina szybciej działa. Pij wodę!" })
        : weather.temp <= 0
          ? i18n.t('auto.mroz_opoznienie_wchlaniania_in', { defaultValue: "Mróz: wolniejsze wchłanianie. Chroń sprzęt!" })
          : "Stabilne warunki pogodowe dla insuliny.";

    return (
      <div className="w-[164px] h-[84px] shrink-0 snap-start p-2.5 rounded-2xl bg-white/95 dark:bg-slate-900/75 flex flex-col justify-between">
        <div className="flex items-center gap-1.5">
          <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
            {alertIcon}
          </span>
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 truncate">
            {i18n.t('auto.wskazowka', { defaultValue: 'Wskazówka' })}
          </span>
        </div>
        <p className="text-[10px] font-bold text-slate-700 dark:text-slate-200 leading-tight line-clamp-2">
          {tipText}
        </p>
      </div>
    );
  }

 return (
 <div className="glass-card mb-0 overflow-hidden relative">
 {/* Dekoracyjne rozmycie w tle */}
 {weather.temp >= 25 && <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/10 blur-[50px] -mr-10 -mt-10 pointer-events-none"></div>}
 {weather.temp <= 0 && <div className="absolute top-0 right-0 w-32 h-32 bg-sky-500/10 blur-[50px] -mr-10 -mt-10 pointer-events-none"></div>}

 <div className={compact ? "p-4" : "p-6"}>
 <div className="flex items-start justify-between mb-3">
 <div className="flex items-center gap-3">
 <div className="w-10 h-10 rounded-xl bg-slate-100/85 dark:bg-white/5 flex items-center justify-center shadow-xs border-0 glass-target shrink-0">
 {renderWeatherIcon()}
 </div>
 <div className="min-w-0">
 <p className="text-2xl font-black text-slate-800 dark:text-white tracking-tighter leading-none">
 {weather.temp}{t('auto.c', { defaultValue: '°C' })}
 </p>
 <div className="flex items-center gap-1.5 mt-1">
 <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest truncate max-w-[100px]">
 {weather.city ? `${weather.city}` : weather.condition}
 </p>
 <button 
 onClick={handleRefreshLoc}
 disabled={loadingLoc}
 className="text-slate-400 hover:text-indigo-500 transition-colors disabled:opacity-50"
 title={t('auto.odśwież_lokalizację_gps', { defaultValue: i18n.t('auto.odswiez_lokalizacje_gps', { defaultValue: "Odśwież lokalizację GPS" }) })}
 >
 {loadingLoc ? <RefreshCw size={10} className="animate-spin" /> : <MapPin size={10} />}
 </button>
 </div>
 </div>
 </div>
 
 {!compact && (
 <div className="flex flex-col items-end gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
 <div className="flex items-center gap-1.5 bg-slate-100/85 dark:bg-white/5 py-1 px-2.5 rounded-full border-0">
 <Wind size={10} />
 <span>{weather.pressure} {t('auto.hpa', { defaultValue: 'hPa' })}</span>
 </div>
 </div>
 )}
 </div>

 <div className={`flex flex-col gap-1 p-3 rounded-[1.3rem] border-0 ${alertBg}`}>
 <div className="flex items-center gap-1.5 border-b border-black/[0.04] dark:border-white/[0.04] pb-1">
 {alertIcon}
 <span className={`text-[9px] font-black uppercase tracking-widest leading-none ${alertColor}`}>
 {compact ? i18n.t('auto.wskazowka', { defaultValue: i18n.t('auto.wskazowka', { defaultValue: "Wskazówka" }) }) : alertTitle}
 </span>
 </div>
 <p className={`text-[10px] font-bold leading-relaxed line-clamp-3 ${alertColor}`}>
 {compact 
 ? (weather.temp >= 30 
 ? i18n.t('auto.upal_insulina_szybciej_sie_wch', { defaultValue: i18n.t('auto.upal_insulina_szybciej_si', { defaultValue: "Upał: Insulina szybciej się wchłania. Nawodnij się!" }) }) 
 : weather.temp <= 0 
 ? i18n.t('auto.mroz_opoznienie_wchlaniania_in', { defaultValue: i18n.t('auto.mroz_opoznienie_wchlanian', { defaultValue: "Mróz: opóźnienie wchłaniania insuliny. Chroń sprzęt!" }) }) 
 : "Stabilne temperatury, bezpieczne warunki dla insuliny.") 
 : alertText}
 </p>
 </div>
 </div>
 </div>
 );
}

