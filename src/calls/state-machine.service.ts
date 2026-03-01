import { Injectable, Logger } from '@nestjs/common';
import { CallRepositoryService } from './call-repository.service';
import {
  CallResult,
  CallSessionRow,
  CallState,
  CallStatus,
  IntentType,
  ObjectionType,
  RiskLevel,
  TranscriptSpeaker,
} from './call-types';
import { IntentClassifierService } from './intent-classifier.service';
import { ScriptService } from './script.service';

@Injectable()
export class StateMachineService {
  private readonly logger = new Logger(StateMachineService.name);
  private readonly unknownStreak = new Map<string, number>();
  private readonly repeatedStateCount = new Map<string, number>();
  private readonly lastState = new Map<string, CallState>();
  private readonly confirmCount = new Map<string, number>();

  constructor(
    private readonly repo: CallRepositoryService,
    private readonly classifier: IntentClassifierService,
    private readonly scriptService: ScriptService,
  ) {}

  async runBotFlowUntilUserNeeded(call: CallSessionRow): Promise<CallSessionRow> {
    let current = call;
    const guard = 8;

    for (let i = 0; i < guard; i += 1) {
      if (current.status === CallStatus.ENDED || current.current_state === CallState.END) {
        return current;
      }

      if (current.current_state === CallState.INIT) {
        const nextState = CallState.GREETING;
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.stateText(current.id, CallState.GREETING, i),
        );
        current = await this.persistState(current, nextState);
        continue;
      }

      if (current.current_state === CallState.GREETING) {
        const nextState = CallState.REFERRAL_INTRO;
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.stateText(current.id, CallState.REFERRAL_INTRO, i),
        );
        current = await this.persistState(current, nextState);
        continue;
      }

      if (current.current_state === CallState.REFERRAL_INTRO) {
        const nextState = CallState.CHECK_REFERRAL_AWARENESS;
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.stateText(current.id, CallState.CHECK_REFERRAL_AWARENESS, i),
        );
        current = await this.persistState(current, nextState);
        return current;
      }

      if (current.current_state === CallState.VALUE_PROPOSITION) {
        const nextState = CallState.ASK_MEETING_OPTIONS;
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.stateText(current.id, CallState.VALUE_PROPOSITION, i),
        );
        current = await this.persistState(current, nextState);
        continue;
      }

      if (current.current_state === CallState.HANDLE_OBJECTION) {
        const objection = current.objection_type ?? ObjectionType.OTHER;
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.objectionText(current.id, objection, i),
        );
        current = await this.persistState(current, CallState.ASK_MEETING_OPTIONS);
        continue;
      }

      if (current.current_state === CallState.ASK_MEETING_OPTIONS) {
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.stateText(current.id, CallState.ASK_MEETING_OPTIONS, i),
        );
        return current;
      }

      if (current.current_state === CallState.CONFIRM_MEETING) {
        const count = this.confirmCount.get(current.id) ?? 0;
        const isSecond = count >= 1;
        await this.repo.insertTranscript(
          current.id,
          current.organization_id,
          TranscriptSpeaker.BOT,
          this.scriptService.getConfirmVariant(isSecond, this.seed(current.id, i + 10)),
        );
        this.confirmCount.set(current.id, count + 1);

        if (isSecond) {
          current = await this.persistState(current, CallState.END, {
            status: CallStatus.ENDED,
            ended_at: new Date().toISOString(),
          });
          await this.repo.insertTranscript(
            current.id,
            current.organization_id,
            TranscriptSpeaker.BOT,
            this.stateText(current.id, CallState.END, i),
          );
          return current;
        }
        return current;
      }

      return current;
    }

    this.logger.warn(`Flow guard reached for call ${current.id}`);
    return current;
  }

  async handleUserMessage(
    call: CallSessionRow,
    text: string,
  ): Promise<{ call: CallSessionRow; intent: IntentType; confidence: number }> {
    const classification = this.classifier.classifyIntent(text);
    await this.repo.insertTranscript(
      call.id,
      call.organization_id,
      TranscriptSpeaker.USER,
      text,
    );

    let nextState = call.current_state;
    let objection = call.objection_type;
    let patch: Partial<CallSessionRow> = {};

    if (call.current_state === CallState.CHECK_REFERRAL_AWARENESS) {
      nextState = CallState.VALUE_PROPOSITION;
    } else if (call.current_state === CallState.ASK_MEETING_OPTIONS) {
      if (
        classification.intent === IntentType.TIME_PROPOSAL ||
        classification.intent === IntentType.AFFIRM
      ) {
        nextState = CallState.CONFIRM_MEETING;
        const meetingStart = this.inferMeetingStart(classification.entities.day, classification.entities.time);
        const meetingEnd = new Date(meetingStart.getTime() + 30 * 60 * 1000);
        patch = {
          meeting_start: meetingStart.toISOString(),
          meeting_end: meetingEnd.toISOString(),
          meeting_location: 'Online / TBD',
          result: CallResult.BOOKED,
        };
        await this.repo.insertTranscript(
          call.id,
          call.organization_id,
          TranscriptSpeaker.SYSTEM,
          'MEETING_BOOKED',
        );
      } else if (
        classification.intent === IntentType.NO_INTEREST ||
        classification.intent === IntentType.NOT_NOW ||
        classification.intent === IntentType.CHECK_REFERRER ||
        classification.intent === IntentType.DONT_KNOW_SCHEDULE
      ) {
        nextState = CallState.HANDLE_OBJECTION;
        objection = this.intentToObjection(classification.intent);
      } else if (classification.intent === IntentType.DECLINE) {
        nextState = CallState.HANDLE_OBJECTION;
        objection = ObjectionType.OTHER;
      }
    }

    const riskPatch = await this.riskPatch(call, nextState, classification.intent);
    const updated = await this.repo.updateCallSession(call.id, call.organization_id, {
      current_state: nextState,
      objection_type: objection,
      last_intent: classification.intent,
      last_confidence: classification.confidence,
      ...patch,
      ...riskPatch,
    });

    const afterBot = await this.runBotFlowUntilUserNeeded(updated);
    return {
      call: afterBot,
      intent: classification.intent,
      confidence: classification.confidence,
    };
  }

  clearInMemoryState(callSessionId: string): void {
    this.unknownStreak.delete(callSessionId);
    this.repeatedStateCount.delete(callSessionId);
    this.lastState.delete(callSessionId);
    this.confirmCount.delete(callSessionId);
  }

  private async persistState(
    call: CallSessionRow,
    nextState: CallState,
    extraPatch?: { status?: CallStatus; ended_at?: string },
  ): Promise<CallSessionRow> {
    const riskPatch = await this.riskPatch(call, nextState, IntentType.UNKNOWN, true);
    return this.repo.updateCallSession(call.id, call.organization_id, {
      current_state: nextState,
      ...riskPatch,
      ...extraPatch,
    });
  }

  private async riskPatch(
    call: CallSessionRow,
    nextState: CallState,
    intent: IntentType,
    skipUnknown = false,
  ): Promise<{ risk_level?: RiskLevel }> {
    const last = this.lastState.get(call.id) ?? call.current_state;
    const repeatedCount = last === nextState ? (this.repeatedStateCount.get(call.id) ?? 0) + 1 : 0;
    this.lastState.set(call.id, nextState);
    this.repeatedStateCount.set(call.id, repeatedCount);

    if (!skipUnknown) {
      if (intent === IntentType.UNKNOWN) {
        const streak = (this.unknownStreak.get(call.id) ?? 0) + 1;
        this.unknownStreak.set(call.id, streak);
        if (streak >= 2) {
          await this.raiseRisk(call);
          return { risk_level: RiskLevel.HIGH };
        }
      } else {
        this.unknownStreak.set(call.id, 0);
      }
    }

    if (repeatedCount >= 2) {
      await this.raiseRisk(call);
      return { risk_level: RiskLevel.HIGH };
    }

    return call.risk_level === RiskLevel.HIGH ? { risk_level: RiskLevel.HIGH } : {};
  }

  private async raiseRisk(call: CallSessionRow): Promise<void> {
    await this.repo.insertTranscript(
      call.id,
      call.organization_id,
      TranscriptSpeaker.SYSTEM,
      'RISK_HIGH_UNKNOWN',
    );
  }

  private stateText(callSessionId: string, state: CallState, round: number): string {
    return this.scriptService.getStateVariant(state, this.seed(callSessionId, round));
  }

  private objectionText(
    callSessionId: string,
    objection: ObjectionType,
    round: number,
  ): string {
    return this.scriptService.getObjectionVariant(
      objection,
      this.seed(callSessionId, round + 99),
    );
  }

  private seed(callSessionId: string, salt: number): number {
    let hash = 0;
    const source = `${callSessionId}:${salt}`;
    for (let i = 0; i < source.length; i += 1) {
      hash = (hash << 5) - hash + source.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash);
  }

  private intentToObjection(intent: IntentType): ObjectionType {
    switch (intent) {
      case IntentType.NO_INTEREST:
        return ObjectionType.NO_INTEREST;
      case IntentType.NOT_NOW:
        return ObjectionType.NOT_NOW;
      case IntentType.CHECK_REFERRER:
        return ObjectionType.CHECK_REFERRER_FIRST;
      case IntentType.DONT_KNOW_SCHEDULE:
        return ObjectionType.DONT_KNOW_SCHEDULE;
      default:
        return ObjectionType.OTHER;
    }
  }

  private inferMeetingStart(day?: string, time?: string): Date {
    const now = new Date();
    const [hours, minutes] = (time ?? '16:00').split(':').map((part) => Number(part));

    if (day === 'утре') {
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      tomorrow.setHours(hours, minutes, 0, 0);
      return tomorrow;
    }

    const target = new Date(now);
    target.setHours(hours, minutes, 0, 0);
    if (target < now) {
      target.setDate(target.getDate() + 1);
    }
    return target;
  }
}
