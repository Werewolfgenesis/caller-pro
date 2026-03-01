import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthContext } from '../auth/auth-context.interface';
import { CallRepositoryService } from './call-repository.service';
import {
  CallResult,
  CallSessionRow,
  CallState,
  CallStatus,
  ObjectionType,
  RiskLevel,
  TranscriptSpeaker,
} from './call-types';
import { SimulationService } from './simulation.service';
import { StateMachineService } from './state-machine.service';
import { BookMeetingDto } from './dto/book-meeting.dto';

@Injectable()
export class CallsService {
  constructor(
    private readonly repo: CallRepositoryService,
    private readonly stateMachine: StateMachineService,
    private readonly simulation: SimulationService,
    private readonly configService: ConfigService,
  ) {}

  async startCall(
    auth: AuthContext,
    leadId: string,
    simulateOverride?: string,
  ): Promise<{ callSessionId: string }> {
    await this.repo.assertLeadInOrganization(leadId, auth.organizationId);
    const call = await this.repo.createCallSession({
      organizationId: auth.organizationId,
      leadId,
      consultantUserId: auth.userId,
    });

    const shouldSimulate = this.resolveSimulation(simulateOverride);
    if (shouldSimulate) {
      await this.simulation.start(call.id, auth.organizationId);
    } else {
      await this.stateMachine.runBotFlowUntilUserNeeded(call);
    }

    return { callSessionId: call.id };
  }

  async takeover(auth: AuthContext, callSessionId: string): Promise<{ ok: true }> {
    await this.repo.getCallOrThrow(callSessionId, auth.organizationId);
    await this.repo.updateCallSession(callSessionId, auth.organizationId, {
      status: CallStatus.HUMAN_ACTIVE,
      risk_level: RiskLevel.OK,
      result: CallResult.HUMAN_TAKEOVER,
    });
    await this.repo.insertTranscript(
      callSessionId,
      auth.organizationId,
      TranscriptSpeaker.SYSTEM,
      'TAKEOVER_STARTED',
    );
    return { ok: true };
  }

  async end(auth: AuthContext, callSessionId: string): Promise<{ ok: true }> {
    const call = await this.repo.getCallOrThrow(callSessionId, auth.organizationId);
    const result = call.result ?? this.deriveResult(call);

    await this.repo.updateCallSession(callSessionId, auth.organizationId, {
      status: CallStatus.ENDED,
      current_state: CallState.END,
      ended_at: new Date().toISOString(),
      result,
    });
    await this.repo.insertTranscript(
      callSessionId,
      auth.organizationId,
      TranscriptSpeaker.SYSTEM,
      'CALL_ENDED',
    );
    this.simulation.cancel(callSessionId);
    return { ok: true };
  }

  async bookMeeting(
    auth: AuthContext,
    callSessionId: string,
    dto: BookMeetingDto,
  ): Promise<{ ok: true }> {
    await this.repo.getCallOrThrow(callSessionId, auth.organizationId);
    await this.repo.updateCallSession(callSessionId, auth.organizationId, {
      meeting_start: dto.meetingStart,
      meeting_end: dto.meetingEnd,
      meeting_location: dto.meetingLocation,
      result: CallResult.BOOKED,
      current_state: CallState.CONFIRM_MEETING,
    });
    await this.repo.insertTranscript(
      callSessionId,
      auth.organizationId,
      TranscriptSpeaker.SYSTEM,
      'MEETING_BOOKED',
    );
    const refreshed = await this.repo.getCallOrThrow(callSessionId, auth.organizationId);
    await this.stateMachine.runBotFlowUntilUserNeeded(refreshed);
    return { ok: true };
  }

  async userMessage(
    auth: AuthContext,
    callSessionId: string,
    text: string,
  ): Promise<{ ok: true }> {
    const call = await this.repo.getCallOrThrow(callSessionId, auth.organizationId);
    if (call.status === CallStatus.ENDED || call.current_state === CallState.END) {
      return { ok: true };
    }
    await this.stateMachine.handleUserMessage(call, text);
    return { ok: true };
  }

  private resolveSimulation(simulateOverride?: string): boolean {
    if (typeof simulateOverride !== 'undefined') {
      return ['1', 'true', 'yes', 'on'].includes(simulateOverride.toLowerCase());
    }
    const fromEnv = this.configService.get<string>('SIMULATE_CALLS') ?? 'true';
    return ['1', 'true', 'yes', 'on'].includes(fromEnv.toLowerCase());
  }

  private deriveResult(call: CallSessionRow): CallResult {
    if (call.result === CallResult.BOOKED || call.meeting_start) {
      return CallResult.BOOKED;
    }
    if (call.objection_type === ObjectionType.NO_INTEREST) {
      return CallResult.NO_INTEREST;
    }
    return CallResult.FOLLOW_UP;
  }
}
