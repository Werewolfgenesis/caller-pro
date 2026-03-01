import { Injectable } from '@nestjs/common';
import {
  IntentClassification,
  IntentEntities,
  IntentType,
} from './call-types';

@Injectable()
export class IntentClassifierService {
  classifyIntent(text: string): IntentClassification {
    const normalized = text.toLowerCase().trim();
    const entities = this.extractEntities(normalized);

    if (this.matchesAny(normalized, ['нямам интерес', 'не ме интересува', 'не се интересувам'])) {
      return { intent: IntentType.NO_INTEREST, confidence: 0.95, entities };
    }
    if (this.matchesAny(normalized, ['не ми е удобно', 'сега не мога', 'на работа съм', 'по-късно'])) {
      return { intent: IntentType.NOT_NOW, confidence: 0.9, entities };
    }
    if (
      this.matchesAny(normalized, [
        'ще говоря с петър',
        'ще се чуя с препоръчителя',
        'първо с петър',
      ])
    ) {
      return { intent: IntentType.CHECK_REFERRER, confidence: 0.92, entities };
    }
    if (this.matchesAny(normalized, ['не си знам графика', 'не знам кога', 'ще видя'])) {
      return { intent: IntentType.DONT_KNOW_SCHEDULE, confidence: 0.88, entities };
    }
    if (this.isTimeProposal(normalized, entities)) {
      return { intent: IntentType.TIME_PROPOSAL, confidence: 0.86, entities };
    }
    if (this.matchesAnyWord(normalized, ['да', 'ок', 'става'])) {
      return { intent: IntentType.AFFIRM, confidence: 0.75, entities };
    }
    if (this.matchesAnyWord(normalized, ['не', 'няма', 'не може'])) {
      return { intent: IntentType.DECLINE, confidence: 0.75, entities };
    }

    return { intent: IntentType.UNKNOWN, confidence: 0.3, entities };
  }

  private extractEntities(text: string): IntentEntities {
    const dayRegex =
      /\b(понеделник|вторник|сряда|четвъртък|петък|събота|неделя|утре|днес)\b/;
    const timeRegex = /\b([01]?\d|2[0-3]):([0-5]\d)\b/;
    const dayMatch = text.match(dayRegex);
    const timeMatch = text.match(timeRegex);
    return {
      day: dayMatch?.[1],
      time: timeMatch?.[0],
    };
  }

  private isTimeProposal(text: string, entities: IntentEntities): boolean {
    return Boolean(entities.day || entities.time || /\b(в \d{1,2} часа)\b/.test(text));
  }

  private matchesAny(text: string, entries: string[]): boolean {
    return entries.some((entry) => text.includes(entry));
  }

  private matchesAnyWord(text: string, entries: string[]): boolean {
    return entries.some((entry) => new RegExp(`\\b${entry}\\b`, 'i').test(text));
  }
}
