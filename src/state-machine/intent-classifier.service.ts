import { Injectable } from '@nestjs/common';

export type IntentType =
  | 'AFFIRM'
  | 'DECLINE'
  | 'NO_INTEREST'
  | 'NOT_NOW'
  | 'CHECK_REFERRER'
  | 'DONT_KNOW_SCHEDULE'
  | 'TIME_PROPOSAL'
  | 'UNKNOWN';

export interface IntentEntities {
  day?: string;
  time?: string;
}

export interface IntentClassification {
  intent: IntentType;
  confidence: number;
  entities: IntentEntities;
}

@Injectable()
export class IntentClassifierService {
  classify(input: string): IntentClassification {
    const text = input.toLowerCase().trim();
    const entities = this.extractEntities(text);

    if (
      this.hasAny(text, [
        'нямам интерес',
        'не ме интересува',
        'не желая',
        'не искам',
      ])
    ) {
      return { intent: 'NO_INTEREST', confidence: 0.95, entities };
    }

    if (
      this.hasAny(text, [
        'не е удобно',
        'сега не мога',
        'по-късно',
        'нямам време сега',
      ])
    ) {
      return { intent: 'NOT_NOW', confidence: 0.9, entities };
    }

    if (
      this.hasAny(text, [
        'ще питам',
        'ще говоря с',
        'да проверя с препоръчителя',
        'първо с него',
      ])
    ) {
      return { intent: 'CHECK_REFERRER', confidence: 0.88, entities };
    }

    if (
      this.hasAny(text, [
        'не знам графика',
        'не съм сигурен кога',
        'не знам програмата',
      ])
    ) {
      return { intent: 'DONT_KNOW_SCHEDULE', confidence: 0.85, entities };
    }

    if (this.isTimeProposal(text, entities)) {
      return { intent: 'TIME_PROPOSAL', confidence: 0.87, entities };
    }

    if (this.hasAnyWord(text, ['да', 'добре', 'ок', 'съгласен', 'става'])) {
      return { intent: 'AFFIRM', confidence: 0.78, entities };
    }

    if (this.isDecline(text)) {
      return { intent: 'DECLINE', confidence: 0.75, entities };
    }

    return { intent: 'UNKNOWN', confidence: 0.6, entities };
  }

  private extractEntities(text: string): IntentEntities {
    const dayRegex =
      /(?:^|[\s,.!?;:])(понеделник|вторник|сряда|четвъртък|петък|събота|неделя|днес|утре)(?:$|[\s,.!?;:])/;
    const timeRegex = /(?:^|[\s,.!?;:])([01]?\d|2[0-3])([:.][0-5]\d)?(?:$|[\s,.!?;:])/;

    const dayMatch = text.match(dayRegex);
    const timeMatch = text.match(timeRegex);
    const hour = timeMatch?.[1];
    const minutePart = timeMatch?.[2]?.replace('.', ':');

    const time =
      hour === undefined ? undefined : `${hour.padStart(2, '0')}${minutePart ?? ':00'}`;
    return {
      day: dayMatch?.[1],
      time,
    };
  }

  private isTimeProposal(text: string, entities: IntentEntities): boolean {
    if (entities.day || entities.time) {
      return true;
    }
    return /\b(в\s*\d{1,2}([:.][0-5]\d)?|часа|сутрин|следобед)\b/.test(text);
  }

  private hasAny(text: string, phrases: string[]): boolean {
    return phrases.some((phrase) => text.includes(phrase));
  }

  private hasAnyWord(text: string, words: string[]): boolean {
    const tokens = text
      .replace(/[,.!?;:"'()]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    return words.some((word) => tokens.includes(word));
  }

  private isDecline(text: string): boolean {
    if (text === 'не') {
      return true;
    }

    return this.hasAny(text, ['отказвам', 'няма', 'не искам']);
  }
}
