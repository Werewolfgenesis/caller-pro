export enum CallStatus {
  ACTIVE = 'ACTIVE',
  HUMAN_ACTIVE = 'HUMAN_ACTIVE',
  ENDED = 'ENDED',
}

export enum CallResult {
  BOOKED = 'BOOKED',
  NO_INTEREST = 'NO_INTEREST',
  FOLLOW_UP = 'FOLLOW_UP',
  HUMAN_TAKEOVER = 'HUMAN_TAKEOVER',
}

export enum CallState {
  INIT = 'INIT',
  GREETING = 'GREETING',
  REFERRAL_INTRO = 'REFERRAL_INTRO',
  CHECK_REFERRAL_AWARENESS = 'CHECK_REFERRAL_AWARENESS',
  VALUE_PROPOSITION = 'VALUE_PROPOSITION',
  ASK_MEETING_OPTIONS = 'ASK_MEETING_OPTIONS',
  HANDLE_OBJECTION = 'HANDLE_OBJECTION',
  CONFIRM_MEETING = 'CONFIRM_MEETING',
  END = 'END',
}

export enum RiskLevel {
  OK = 'OK',
  HIGH = 'HIGH',
}

export enum ObjectionType {
  NO_INTEREST = 'NO_INTEREST',
  NOT_NOW = 'NOT_NOW',
  CHECK_REFERRER_FIRST = 'CHECK_REFERRER_FIRST',
  DONT_KNOW_SCHEDULE = 'DONT_KNOW_SCHEDULE',
  OTHER = 'OTHER',
}

export enum IntentType {
  AFFIRM = 'AFFIRM',
  DECLINE = 'DECLINE',
  NO_INTEREST = 'NO_INTEREST',
  NOT_NOW = 'NOT_NOW',
  CHECK_REFERRER = 'CHECK_REFERRER',
  DONT_KNOW_SCHEDULE = 'DONT_KNOW_SCHEDULE',
  TIME_PROPOSAL = 'TIME_PROPOSAL',
  UNKNOWN = 'UNKNOWN',
}

export enum TranscriptSpeaker {
  BOT = 'BOT',
  USER = 'USER',
  SYSTEM = 'SYSTEM',
}

export interface IntentEntities {
  day?: string;
  time?: string;
}

export interface IntentClassification {
  intent: IntentType;
  confidence: number;
  entities: IntentEntities;
}

export interface CallSessionRow {
  id: string;
  organization_id: string;
  lead_id: string;
  consultant_user_id: string;
  status: CallStatus;
  current_state: CallState;
  risk_level: RiskLevel;
  objection_type: ObjectionType | null;
  result: CallResult | null;
  last_intent: IntentType | null;
  last_confidence: number | null;
  meeting_start: string | null;
  meeting_end: string | null;
  meeting_location: string | null;
}
