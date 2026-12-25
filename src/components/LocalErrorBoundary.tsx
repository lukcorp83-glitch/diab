import React, { Component, ReactNode } from "react";
import i18n from "../i18n";

interface Props { children: ReactNode; fallback?: ReactNode; }
interface State { hasError: boolean; error: Error | null; componentStack: string; }

export class LocalErrorBoundary extends Component<Props, State> {
 public state: State = { hasError: false, error: null, componentStack: "" };

 public static getDerivedStateFromError(error: Error): Partial<State> {
 return { hasError: true, error };
 }

 public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
 console.error("Uncaught error:", error, errorInfo);
 this.setState({ componentStack: errorInfo?.componentStack || "" });
 try {
 localStorage.setItem("lastAppError", JSON.stringify({ message: error.message, stack: error.stack, componentStack: errorInfo?.componentStack, time: new Date().toISOString() }));
 } catch (e) {}
 }

 public render() {
 if (this.state.hasError) {
 if (this.props.fallback) return this.props.fallback;
 return (
 <div className="absolute inset-0 z-[9999] p-8 text-white font-bold bg-rose-600 flex flex-col items-center justify-center overflow-auto">
 <h2 className="text-3xl mb-4">CRASH!</h2>
 <p className="text-sm border border-white/50 p-4 bg-black/20 rounded-xl max-w-full break-words">
 {this.state.error?.message}
 </p>
 {this.state.componentStack && (
 <pre className="mt-3 text-[10px] leading-snug opacity-80 bg-black/25 p-3 rounded-xl max-w-full max-h-36 overflow-auto whitespace-pre-wrap">
 {this.state.componentStack.trim().split('\n').slice(0, 4).join('\n')}
 </pre>
 )}
 {this.state.error?.stack && (
 <pre className="mt-2 text-[9px] leading-snug opacity-70 bg-black/20 p-3 rounded-xl max-w-full max-h-32 overflow-auto whitespace-pre-wrap">
 {this.state.error.stack.trim().split('\n').slice(0, 4).join('\n')}
 </pre>
 )}
 <button 
 onClick={() => window.location.reload()}
 className="mt-6 px-6 py-3 bg-white text-rose-600 rounded-full font-black uppercase"
 >
 {i18n.t('auto.odswiez', { defaultValue: i18n.t('auto.odswiez', { defaultValue: "Odśwież" }) })}</button>
 </div>
 );
 }
 return this.props.children;
 }
}


