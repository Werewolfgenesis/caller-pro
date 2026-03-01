import { IntentClassifierService } from '../src/state-machine/intent-classifier.service';
import { StateMachineService } from '../src/state-machine/state-machine.service';

describe('StateMachineService', () => {
  const service = new StateMachineService(new IntentClassifierService());
  const baseCounters = { unknownStreak: 0, sameStateCount: 0 };

  it('moves greeting to referral_intro for non-objection', () => {
    const out = service.transition({
      callSessionId: 'session-1',
      currentState: 'GREETING',
      userText: 'Да, слушам',
      runtimeCounters: baseCounters,
    });
    expect(out.nextState).toBe('REFERRAL_INTRO');
    expect(out.botMessages.length).toBe(1);
  });

  it('routes objections to objection handling and back to meeting options', () => {
    const out = service.transition({
      callSessionId: 'session-2',
      currentState: 'VALUE_PROPOSITION',
      userText: 'Нямам интерес.',
      runtimeCounters: baseCounters,
    });
    expect(out.objectionType).toBe('NO_INTEREST');
    expect(out.nextState).toBe('ASK_MEETING_OPTIONS');
    expect(out.botMessages.length).toBe(2);
  });

  it('requires affirm in confirm_meeting to end', () => {
    const out = service.transition({
      callSessionId: 'session-3',
      currentState: 'CONFIRM_MEETING',
      userText: 'Да, потвърждавам',
      runtimeCounters: baseCounters,
    });
    expect(out.nextState).toBe('END');
    expect(out.shouldEnd).toBe(true);
  });

  it('raises high risk after two unknowns in a row', () => {
    const first = service.transition({
      callSessionId: 'session-4',
      currentState: 'ASK_MEETING_OPTIONS',
      userText: 'ммм',
      runtimeCounters: baseCounters,
    });
    const second = service.transition({
      callSessionId: 'session-4',
      currentState: first.nextState,
      userText: 'не разбирам',
      runtimeCounters: first.runtimeCounters,
    });
    expect(second.riskLevel).toBe('HIGH');
  });
});
