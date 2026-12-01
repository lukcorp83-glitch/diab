import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NotificationBridgePlugin {
  checkPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<void>;
  requestActiveNotifications(): Promise<void>;
  getGlucoseHistory(): Promise<{ history: string }>;
  getTreatmentHistory(): Promise<{ history: string }>;
  updateForegroundNotification(options: { title: string, text: string }): Promise<void>;
  setOngoingNotificationEnabled(options: { enabled: boolean }): Promise<void>;
  startLiveTimer(options: { targetTime: number; title?: string; text?: string; id?: number }): Promise<void>;
  stopLiveTimer(options?: { id?: number }): Promise<void>;
  syncAlertPreferences(options: { hypoEnabled: boolean; hyperEnabled: boolean; targetMin?: number; targetMax?: number; discreetHapticsEnabled?: boolean }): Promise<void>;
  triggerNativeGlucoseAlert(options: { title: string; body: string; isHigh: boolean; value: number }): Promise<void>;
  getLastAlertInfo(): Promise<{ lastAlertTime: number; lastAlertType: string }>;
  isBatteryOptimizationIgnored(): Promise<{ isIgnored: boolean }>;
  requestIgnoreBatteryOptimization(): Promise<void>;
  openDreamSettings(): Promise<void>;
  addListener(
    eventName: 'glucoseNotificationReceived',
    listenerFunc: (data: { glucose: number; iob: number; package: string; trend?: string; delta?: number; timestamp?: number }) => void,
  ): Promise<any>;
  addListener(
    eventName: 'treatmentNotificationReceived',
    listenerFunc: (data: { insulin: number; carbs: number; eventType?: string; notes?: string; timestamp: number }) => void,
  ): Promise<any>;
}

export const NotificationBridge: any = Capacitor.Plugins?.NotificationBridge || registerPlugin<NotificationBridgePlugin>('NotificationBridge');

