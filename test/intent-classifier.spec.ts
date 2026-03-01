import { IntentClassifierService } from '../src/state-machine/intent-classifier.service';

describe('IntentClassifierService', () => {
  const classifier = new IntentClassifierService();

  it('classifies clear no-interest', () => {
    const out = classifier.classify('Нямам интерес, благодаря.');
    expect(out.intent).toBe('NO_INTEREST');
    expect(out.confidence).toBeGreaterThan(0.9);
  });

  it('classifies time proposals with entities', () => {
    const out = classifier.classify('Може утре в 15:30');
    expect(out.intent).toBe('TIME_PROPOSAL');
    expect(out.entities.day).toBe('утре');
    expect(out.entities.time).toBe('15:30');
  });

  it('falls back to unknown', () => {
    const out = classifier.classify('Хммм.');
    expect(out.intent).toBe('UNKNOWN');
  });
});
