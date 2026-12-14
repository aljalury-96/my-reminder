export type TargetType = 'number' | 'group';
export type FrequencyType = 'once' | 'weekly' | 'monthly';
export type HistoryStatus = 'sent' | 'failed';
export type AppTab = 'bulk' | 'whatsapp' | 'reminders' | 'history' | 'settings';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const VALIDATION_LIMITS = {
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 254,
  PHOTO_URL_MAX: 32768,
  FONNTE_TOKEN_MAX: 512,
  COUNTRY_CODE_MAX: 8,
  COUNTRY_CODE_REGEX: /^[0-9]{1,8}$/,
  DEVICE_NAME_MAX: 120,
  DEVICE_NUMBER_MAX: 32,
  DEVICE_STATUS_MAX: 40,
  TARGET_NAME_MAX: 100,
  TARGET_IDENTIFIER_MAX: 128,
  TARGET_DESC_MAX: 200,
  GROUP_MAX_TARGETS: 100,
  MESSAGE_MAX: 2000,
  SEND_TIME_REGEX: /^([01][0-9]|2[0-3]):([0-5][0-9])$/,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
} as const;

export interface FonnteSettings {
  ownerId: string;
  token: string;
  countryCode: string;
  deviceName: string;
  deviceNumber: string;
  deviceStatus: string;
  isConnected: boolean;
}

export interface WhatsAppTarget {
  id: string;
  ownerId: string;
  type: TargetType;
  name: string;
  identifier: string;
  description: string;
  memberCount: number;
  isConnected: boolean;
  verifiedAt: string;
}

export interface TargetGroup {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  targetIds: string[];
}

export interface Reminder {
  id: string;
  ownerId: string;
  message: string;
  targetId: string;
  targetType: TargetType;
  targetName: string;
  targetIdentifier: string;
  frequency: FrequencyType;
  sendTime: string;
  sendDate: string;
  dayOfWeek: number;
  dayOfMonth: number;
  isActive: boolean;
  lastSentAt: string;
  nextRunAt: string;
}

export interface MessageHistory {
  id: string;
  ownerId: string;
  reminderId: string;
  message: string;
  targetType: TargetType;
  targetName: string;
  targetIdentifier: string;
  frequency: FrequencyType;
  status: HistoryStatus;
  providerMessageId: string;
  detail: string;
  sentAt: string;
}
