import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service';
import {
  CallResult,
  CallSessionRow,
  CallState,
  CallStatus,
  ObjectionType,
  RiskLevel,
  TranscriptSpeaker,
} from './call-types';

interface CallSessionCreateInput {
  organizationId: string;
  leadId: string;
  consultantUserId: string;
}

interface CallSessionPatch {
  status?: CallStatus;
  current_state?: CallState;
  risk_level?: RiskLevel;
  objection_type?: ObjectionType | null;
  result?: CallResult | null;
  last_intent?: string | null;
  last_confidence?: number | null;
  meeting_start?: string | null;
  meeting_end?: string | null;
  meeting_location?: string | null;
  started_at?: string;
  ended_at?: string;
}

@Injectable()
export class CallRepositoryService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async assertLeadInOrganization(
    leadId: string,
    organizationId: string,
  ): Promise<void> {
    const { data, error } = await this.supabaseService.adminClient
      .from('leads')
      .select('id, organization_id')
      .eq('id', leadId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(error.message);
    }

    if (!data) {
      throw new ForbiddenException('Lead is not accessible for this organization');
    }
  }

  async createCallSession(input: CallSessionCreateInput): Promise<CallSessionRow> {
    const { data, error } = await this.supabaseService.adminClient
      .from('call_sessions')
      .insert({
        organization_id: input.organizationId,
        lead_id: input.leadId,
        consultant_user_id: input.consultantUserId,
        status: CallStatus.ACTIVE,
        current_state: CallState.INIT,
        risk_level: RiskLevel.OK,
        started_at: new Date().toISOString(),
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new InternalServerErrorException(error?.message ?? 'Failed creating call');
    }

    return data as CallSessionRow;
  }

  async getCallOrThrow(
    callSessionId: string,
    organizationId: string,
  ): Promise<CallSessionRow> {
    const { data, error } = await this.supabaseService.adminClient
      .from('call_sessions')
      .select('*')
      .eq('id', callSessionId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(error.message);
    }
    if (!data) {
      throw new NotFoundException('Call session not found');
    }
    if (data.organization_id !== organizationId) {
      throw new ForbiddenException('Cross-tenant access denied');
    }
    return data as CallSessionRow;
  }

  async updateCallSession(
    callSessionId: string,
    organizationId: string,
    patch: CallSessionPatch,
  ): Promise<CallSessionRow> {
    const { data, error } = await this.supabaseService.adminClient
      .from('call_sessions')
      .update(patch)
      .eq('id', callSessionId)
      .eq('organization_id', organizationId)
      .select('*')
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(error.message);
    }
    if (!data) {
      throw new NotFoundException('Call session not found');
    }

    return data as CallSessionRow;
  }

  async insertTranscript(
    callSessionId: string,
    organizationId: string,
    speaker: TranscriptSpeaker,
    text: string,
  ): Promise<void> {
    const { error } = await this.supabaseService.adminClient
      .from('transcript_lines')
      .insert({
        call_session_id: callSessionId,
        organization_id: organizationId,
        speaker,
        text,
      });

    if (error) {
      throw new InternalServerErrorException(error.message);
    }
  }
}
