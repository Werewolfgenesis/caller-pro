import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RequestUser } from '../auth/auth.types';
import { ElevenLabsService } from '../providers/elevenlabs/elevenlabs.service';
import { ElevenLabsTranscriptEvent } from '../providers/elevenlabs/elevenlabs.types';
import { TwilioService } from '../providers/twilio/twilio.service';
import {
  CallState,
  RuntimeStateCounters,
  StateMachineService,
} from '../state-machine/state-machine.service';
import { SupabaseService } from '../supabase/supabase.service';
import { CallSessionRow, LeadRow } from '../supabase/supabase.types';
import { BookMeetingDto } from './dto/book-meeting.dto';
import { StartCallDto } from './dto/start-call.dto';
import { TakeoverDto } from './dto/takeover.dto';

@Injectable()
export class CallsService {
  private readonly transferBySession = new Map<string, string>();
  private readonly providerCallBySession = new Map<string, string>();
  private readonly runtimeState = new Map<string, RuntimeStateCounters>();

  constructor(
    private readonly configService: ConfigService,
    private readonly supabaseService: SupabaseService,
    private readonly twilioService: TwilioService,
    private readonly elevenLabsService: ElevenLabsService,
    private readonly stateMachineService: StateMachineService,
  ) {
    this.elevenLabsService.setTranscriptHandler((event) =>
      this.processFinalTranscript(event),
    );
  }

  async start(user: RequestUser, dto: StartCallDto): Promise<{ callSessionId: string }> {
    const lead = await this.supabaseService.getLeadForOrganization(dto.leadId, user.orgId);
    if (!lead) {
      throw new NotFoundException('Lead not found for organization');
    }

    const created = await this.supabaseService.createCallSession({
      organization_id: user.orgId,
      lead_id: dto.leadId,
      consultant_user_id: user.userId,
      status: 'ACTIVE',
      current_state: 'INIT',
      risk_level: 'OK',
    });

    if (dto.humanTransferNumber) {
      this.transferBySession.set(created.id, dto.humanTransferNumber);
    }
    this.runtimeState.set(created.id, { unknownStreak: 0, sameStateCount: 0 });

    await this.bootstrapCall(created.id, user.orgId, lead);
    return { callSessionId: created.id };
  }

  async takeover(
    user: RequestUser,
    callSessionId: string,
    dto: TakeoverDto,
  ): Promise<{ ok: true }> {
    await this.requireCallForOrg(callSessionId, user.orgId);

    const destination = dto.destination ?? this.transferBySession.get(callSessionId);
    if (!destination) {
      throw new BadRequestException(
        'Transfer destination missing; provide destination or start with humanTransferNumber',
      );
    }

    const providerCallId = this.providerCallBySession.get(callSessionId);
    if (providerCallId) {
      await this.twilioService.transferCall(providerCallId, destination);
    }

    await this.supabaseService.updateCallSessionForOrg(callSessionId, user.orgId, {
      status: 'HUMAN_ACTIVE',
      result: 'HUMAN_TAKEOVER',
    });
    await this.supabaseService.insertTranscriptLine({
      organization_id: user.orgId,
      call_session_id: callSessionId,
      speaker: 'SYSTEM',
      text: 'Human takeover initiated',
      confidence: 1,
    });

    return { ok: true };
  }

  async end(user: RequestUser, callSessionId: string): Promise<{ ok: true }> {
    await this.requireCallForOrg(callSessionId, user.orgId);
    await this.endSession(callSessionId, user.orgId);
    return { ok: true };
  }

  async bookMeeting(
    user: RequestUser,
    callSessionId: string,
    dto: BookMeetingDto,
  ): Promise<{ ok: true }> {
    await this.requireCallForOrg(callSessionId, user.orgId);
    await this.supabaseService.updateCallSessionForOrg(callSessionId, user.orgId, {
      meeting_start: dto.meetingStart,
      meeting_end: dto.meetingEnd,
      meeting_location: dto.meetingLocation,
      result: 'BOOKED',
    });
    await this.supabaseService.insertTranscriptLine({
      organization_id: user.orgId,
      call_session_id: callSessionId,
      speaker: 'SYSTEM',
      text: 'Meeting booked',
      confidence: 1,
    });
    return { ok: true };
  }

  async mockUserSays(
    user: RequestUser,
    callSessionId: string,
    text: string,
  ): Promise<{ ok: true }> {
    await this.requireCallForOrg(callSessionId, user.orgId);
    if (this.providerMode() !== 'mock') {
      throw new BadRequestException('mock-user-says is only allowed in PROVIDER_MODE=mock');
    }

    await this.elevenLabsService.ingestMockTranscript(callSessionId, text);
    return { ok: true };
  }

  private async bootstrapCall(callSessionId: string, orgId: string, lead: LeadRow): Promise<void> {
    const greetingState = this.stateMachineService.openingState();
    const greetingText = this.stateMachineService.openingPrompt(callSessionId);

    await this.supabaseService.updateCallSessionById(callSessionId, {
      current_state: greetingState,
      status: 'ACTIVE',
      risk_level: 'OK',
    });
    await this.supabaseService.insertTranscriptLine({
      organization_id: orgId,
      call_session_id: callSessionId,
      speaker: 'BOT',
      text: greetingText,
      confidence: 1,
    });

    await this.elevenLabsService.startSession(callSessionId);
    await this.elevenLabsService.sendInstruction(callSessionId, {
      text: greetingText,
      state: greetingState,
    });

    if (this.providerMode() === 'mock') {
      return;
    }

    const toPhone = this.extractLeadPhone(lead);
    if (!toPhone) {
      throw new BadRequestException('Could not determine lead phone number from leads row');
    }

    const fromNumber = this.configService.get<string>('TWILIO_FROM_NUMBER');
    const webhookBase = this.configService.get<string>('TWILIO_WEBHOOK_BASE_URL');
    if (!fromNumber || !webhookBase) {
      throw new BadRequestException('TWILIO_FROM_NUMBER and TWILIO_WEBHOOK_BASE_URL are required');
    }

    const providerCallId = await this.twilioService.startOutboundCall(
      toPhone,
      fromNumber,
      `${webhookBase}/twilio/voice`,
      `${webhookBase}/twilio/status`,
      callSessionId,
    );
    this.providerCallBySession.set(callSessionId, providerCallId);
  }

  private async processFinalTranscript(event: ElevenLabsTranscriptEvent): Promise<void> {
    const session = await this.supabaseService.getCallSessionById(event.callSessionId);
    if (!session || session.status === 'ENDED' || session.current_state === 'END') {
      return;
    }

    await this.supabaseService.insertTranscriptLine({
      organization_id: session.organization_id,
      call_session_id: session.id,
      speaker: 'USER',
      text: event.text,
      confidence: event.confidence,
    });

    const counters = this.runtimeState.get(session.id) ?? {
      unknownStreak: 0,
      sameStateCount: 0,
    };
    const currentState = this.normalizeState(session.current_state);
    const result = this.stateMachineService.transition({
      callSessionId: session.id,
      currentState,
      userText: event.text,
      runtimeCounters: counters,
    });
    this.runtimeState.set(session.id, result.runtimeCounters);

    if (result.preState === 'HANDLE_OBJECTION') {
      await this.supabaseService.updateCallSessionById(session.id, {
        current_state: 'HANDLE_OBJECTION',
        objection_type: result.objectionType,
        risk_level: result.riskLevel,
        last_intent: result.intent.intent,
        last_confidence: result.intent.confidence,
      });
    }

    for (const botText of result.botMessages) {
      await this.supabaseService.insertTranscriptLine({
        organization_id: session.organization_id,
        call_session_id: session.id,
        speaker: 'BOT',
        text: botText,
        confidence: 1,
      });
      await this.elevenLabsService.sendInstruction(session.id, {
        text: botText,
        state: result.nextState,
      });
    }

    if (result.riskLevel === 'HIGH') {
      await this.supabaseService.insertTranscriptLine({
        organization_id: session.organization_id,
        call_session_id: session.id,
        speaker: 'SYSTEM',
        text: this.stateMachineService.takeoverRecommendation(),
        confidence: 1,
      });
    }

    await this.supabaseService.updateCallSessionById(session.id, {
      current_state: result.nextState,
      objection_type: result.objectionType,
      risk_level: result.riskLevel,
      last_intent: result.intent.intent,
      last_confidence: result.intent.confidence,
      result: result.nextState === 'END' ? 'BOOKED' : session.result,
    });

    if (result.shouldEnd || result.nextState === 'END') {
      await this.endSession(session.id, session.organization_id);
    }
  }

  private async endSession(callSessionId: string, orgId: string): Promise<void> {
    const providerCallId = this.providerCallBySession.get(callSessionId);
    if (providerCallId) {
      await this.twilioService.endCall(providerCallId);
    }
    await this.elevenLabsService.stopSession(callSessionId);
    await this.supabaseService.updateCallSessionById(callSessionId, {
      status: 'ENDED',
      current_state: 'END',
      ended_at: new Date().toISOString(),
    });
    await this.supabaseService.insertTranscriptLine({
      organization_id: orgId,
      call_session_id: callSessionId,
      speaker: 'SYSTEM',
      text: 'Call ended',
      confidence: 1,
    });
  }

  private async requireCallForOrg(callSessionId: string, orgId: string): Promise<CallSessionRow> {
    const call = await this.supabaseService.getCallSessionForOrg(callSessionId, orgId);
    if (!call) {
      throw new NotFoundException('Call session not found for organization');
    }
    return call;
  }

  private providerMode(): 'mock' | 'live' {
    return this.configService.get<string>('PROVIDER_MODE') === 'live' ? 'live' : 'mock';
  }

  private normalizeState(state: string): CallState {
    const valid: CallState[] = [
      'INIT',
      'GREETING',
      'REFERRAL_INTRO',
      'CHECK_REFERRAL_AWARENESS',
      'VALUE_PROPOSITION',
      'ASK_MEETING_OPTIONS',
      'HANDLE_OBJECTION',
      'CONFIRM_MEETING',
      'END',
    ];
    return (valid.includes(state as CallState) ? state : 'INIT') as CallState;
  }

  private extractLeadPhone(lead: LeadRow): string | null {
    const candidates: Array<string | null | undefined> = [
      lead.phone,
      lead.phone_number,
      lead.mobile_phone,
      lead.mobile,
      typeof lead['phoneNumber'] === 'string' ? (lead['phoneNumber'] as string) : undefined,
    ];
    const selected = candidates.find((value) => typeof value === 'string' && value.trim().length);
    return selected ? selected.trim() : null;
  }
}
