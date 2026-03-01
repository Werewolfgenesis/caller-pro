import { Injectable } from '@nestjs/common';
import script from './script/bg_referral_script.json';
import {
  IntentClassification,
  IntentClassifierService,
  IntentType,
} from './intent-classifier.service';

export type CallState =
  | 'INIT'
  | 'GREETING'
  | 'REFERRAL_INTRO'
  | 'CHECK_REFERRAL_AWARENESS'
  | 'VALUE_PROPOSITION'
  | 'ASK_MEETING_OPTIONS'
  | 'HANDLE_OBJECTION'
  | 'CONFIRM_MEETING'
  | 'END';

export type RiskLevel = 'OK' | 'HIGH';

export type ObjectionType =
  | 'NO_INTEREST'
  | 'NOT_NOW'
  | 'CHECK_REFERRER_FIRST'
  | 'DONT_KNOW_SCHEDULE'
  | 'OTHER';

export interface RuntimeStateCounters {
  unknownStreak: number;
  sameStateCount: number;
}

export interface TransitionInput {
  callSessionId: string;
  currentState: CallState;
  userText: string;
  runtimeCounters: RuntimeStateCounters;
}

export interface TransitionResult {
  preState?: CallState;
  nextState: CallState;
  intent: IntentClassification;
  objectionType: ObjectionType | null;
  riskLevel: RiskLevel;
  riskReason?: string;
  botMessages: string[];
  shouldEnd: boolean;
  runtimeCounters: RuntimeStateCounters;
}

@Injectable()
export class StateMachineService {
  constructor(private readonly classifier: IntentClassifierService) {}

  openingState(): CallState {
    return 'GREETING';
  }

  openingPrompt(callSessionId: string): string {
    return this.pickVariant(callSessionId, 'GREETING');
  }

  takeoverRecommendation(): string {
    return script.ESCALATION_SAFE[0];
  }

  transition(input: TransitionInput): TransitionResult {
    const intent = this.classifier.classify(input.userText);
    const objectionType = this.mapObjection(intent.intent);
    const isObjection = objectionType !== null;

    let nextState: CallState = input.currentState;
    let preState: CallState | undefined;
    let botMessages: string[] = [];
    let shouldEnd = false;

    if (isObjection) {
      preState = 'HANDLE_OBJECTION';
      botMessages = [
        this.pickObjectionVariant(input.callSessionId, objectionType),
        this.pickVariant(input.callSessionId, 'ASK_MEETING_OPTIONS'),
      ];
      nextState = 'ASK_MEETING_OPTIONS';
    } else {
      const regular = this.transitionWithoutObjection(
        input.callSessionId,
        input.currentState,
        intent.intent,
      );
      nextState = regular.nextState;
      botMessages = regular.botMessages;
      shouldEnd = regular.shouldEnd;
    }

    const nextRuntime: RuntimeStateCounters = {
      unknownStreak: intent.intent === 'UNKNOWN' ? input.runtimeCounters.unknownStreak + 1 : 0,
      sameStateCount:
        nextState === input.currentState ? input.runtimeCounters.sameStateCount + 1 : 0,
    };

    let riskLevel: RiskLevel = 'OK';
    let riskReason: string | undefined;
    if (nextRuntime.unknownStreak >= 2) {
      riskLevel = 'HIGH';
      riskReason = 'Two consecutive UNKNOWN intents';
    } else if (nextRuntime.sameStateCount >= 1) {
      riskLevel = 'HIGH';
      riskReason = 'State loop detected';
    } else if (objectionType === 'OTHER') {
      riskLevel = 'HIGH';
      riskReason = 'Objection OTHER detected';
    }

    return {
      preState,
      nextState,
      intent,
      objectionType,
      riskLevel,
      riskReason,
      botMessages,
      shouldEnd,
      runtimeCounters: nextRuntime,
    };
  }

  private transitionWithoutObjection(
    callSessionId: string,
    currentState: CallState,
    intent: IntentType,
  ): { nextState: CallState; botMessages: string[]; shouldEnd: boolean } {
    if (currentState === 'INIT') {
      return {
        nextState: 'GREETING',
        botMessages: [this.pickVariant(callSessionId, 'GREETING')],
        shouldEnd: false,
      };
    }

    if (currentState === 'GREETING') {
      return {
        nextState: 'REFERRAL_INTRO',
        botMessages: [this.pickVariant(callSessionId, 'REFERRAL_INTRO')],
        shouldEnd: false,
      };
    }

    if (currentState === 'REFERRAL_INTRO') {
      return {
        nextState: 'CHECK_REFERRAL_AWARENESS',
        botMessages: [this.pickVariant(callSessionId, 'CHECK_REFERRAL_AWARENESS')],
        shouldEnd: false,
      };
    }

    if (currentState === 'CHECK_REFERRAL_AWARENESS') {
      return {
        nextState: 'VALUE_PROPOSITION',
        botMessages: [this.pickVariant(callSessionId, 'VALUE_PROPOSITION')],
        shouldEnd: false,
      };
    }

    if (currentState === 'VALUE_PROPOSITION') {
      return {
        nextState: 'ASK_MEETING_OPTIONS',
        botMessages: [this.pickVariant(callSessionId, 'ASK_MEETING_OPTIONS')],
        shouldEnd: false,
      };
    }

    if (currentState === 'ASK_MEETING_OPTIONS') {
      if (intent === 'TIME_PROPOSAL' || intent === 'AFFIRM') {
        return {
          nextState: 'CONFIRM_MEETING',
          botMessages: [this.pickVariant(callSessionId, 'CONFIRM_MEETING')],
          shouldEnd: false,
        };
      }
      return {
        nextState: 'ASK_MEETING_OPTIONS',
        botMessages: [this.pickVariant(callSessionId, 'ASK_MEETING_OPTIONS')],
        shouldEnd: false,
      };
    }

    if (currentState === 'CONFIRM_MEETING') {
      if (intent === 'AFFIRM') {
        return {
          nextState: 'END',
          botMessages: [script.END[0]],
          shouldEnd: true,
        };
      }
      return {
        nextState: 'CONFIRM_MEETING',
        botMessages: [this.pickVariant(callSessionId, 'CONFIRM_MEETING')],
        shouldEnd: false,
      };
    }

    if (currentState === 'HANDLE_OBJECTION') {
      return {
        nextState: 'ASK_MEETING_OPTIONS',
        botMessages: [this.pickVariant(callSessionId, 'ASK_MEETING_OPTIONS')],
        shouldEnd: false,
      };
    }

    return {
      nextState: 'END',
      botMessages: [],
      shouldEnd: false,
    };
  }

  private mapObjection(intent: IntentType): ObjectionType | null {
    if (intent === 'NO_INTEREST') {
      return 'NO_INTEREST';
    }
    if (intent === 'NOT_NOW') {
      return 'NOT_NOW';
    }
    if (intent === 'CHECK_REFERRER') {
      return 'CHECK_REFERRER_FIRST';
    }
    if (intent === 'DONT_KNOW_SCHEDULE') {
      return 'DONT_KNOW_SCHEDULE';
    }
    if (intent === 'DECLINE') {
      return 'OTHER';
    }
    return null;
  }

  private pickVariant(callSessionId: string, key: keyof typeof script): string {
    const variants = script[key];
    if (!Array.isArray(variants) || variants.length === 0) {
      return '';
    }
    return variants[this.pickIndex(`${callSessionId}:${String(key)}`, variants.length)];
  }

  private pickObjectionVariant(callSessionId: string, objection: ObjectionType): string {
    const variants =
      script.OBJECTIONS[objection] && script.OBJECTIONS[objection].length > 0
        ? script.OBJECTIONS[objection]
        : script.OBJECTIONS.OTHER;
    return variants[this.pickIndex(`${callSessionId}:${objection}`, variants.length)];
  }

  private pickIndex(seedInput: string, len: number): number {
    let hash = 0;
    for (let i = 0; i < seedInput.length; i += 1) {
      hash = (hash << 5) - hash + seedInput.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % Math.max(1, len);
  }
}
