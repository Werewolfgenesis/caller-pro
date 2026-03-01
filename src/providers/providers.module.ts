import { Module } from '@nestjs/common';
import { StubTelephonyProvider } from './telephony.provider';
import { StubVoiceAIProvider } from './voice-ai.provider';

export const TELEPHONY_PROVIDER = Symbol('TELEPHONY_PROVIDER');
export const VOICE_AI_PROVIDER = Symbol('VOICE_AI_PROVIDER');

@Module({
  providers: [
    {
      provide: TELEPHONY_PROVIDER,
      useClass: StubTelephonyProvider,
    },
    {
      provide: VOICE_AI_PROVIDER,
      useClass: StubVoiceAIProvider,
    },
  ],
  exports: [TELEPHONY_PROVIDER, VOICE_AI_PROVIDER],
})
export class ProvidersModule {}
