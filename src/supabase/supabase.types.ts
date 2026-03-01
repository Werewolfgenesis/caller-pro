export interface ProfileRow {
  user_id: string;
  organization_id: string;
  role: string | null;
  full_name: string | null;
}

export interface LeadRow {
  id: string;
  organization_id: string;
  phone?: string | null;
  phone_number?: string | null;
  mobile?: string | null;
  mobile_phone?: string | null;
  [key: string]: unknown;
}

export interface CallSessionRow {
  id: string;
  organization_id: string;
  lead_id: string;
  consultant_user_id: string;
  status: string;
  current_state: string;
  objection_type: string | null;
  risk_level: string;
  ended_at: string | null;
  result: string | null;
  meeting_start: string | null;
  meeting_end: string | null;
  meeting_location: string | null;
  last_intent: string | null;
  last_confidence: number | null;
}

export interface TranscriptLineRow {
  id: string;
  organization_id: string;
  call_session_id: string;
  speaker: string;
  text: string;
  confidence: number | null;
  created_at: string;
}

export interface CallSessionInsert {
  organization_id: string;
  lead_id: string;
  consultant_user_id: string;
  status: string;
  current_state: string;
  risk_level: string;
}

export interface CallSessionUpdate {
  status?: string;
  current_state?: string;
  objection_type?: string | null;
  risk_level?: string;
  ended_at?: string | null;
  result?: string | null;
  meeting_start?: string | null;
  meeting_end?: string | null;
  meeting_location?: string | null;
  last_intent?: string | null;
  last_confidence?: number | null;
}

export interface TranscriptLineInsert {
  organization_id: string;
  call_session_id: string;
  speaker: string;
  text: string;
  confidence?: number | null;
  created_at?: string;
}
