import type { Express } from 'express';

export interface FonnteCredentialsPayload {
  token?: string;
  countryCode?: string;
}

export interface SendMessagePayload {
  to: string;
  text: string;
  targetType: 'number' | 'group';
  fonnte?: FonnteCredentialsPayload;
}

export function sendViaFonnte(payload: SendMessagePayload): Promise<{
  ok: boolean;
  statusCode: number;
  messageId: string;
  detail: string;
}>;

export function runSchedulerTick(): Promise<void>;
export function registerApiRoutes(app: Express): void;
export function createApiApp(): Express;
