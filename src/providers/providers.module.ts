import { Module } from '@nestjs/common';
import { ElevenLabsModule } from './elevenlabs/elevenlabs.module';
import { TwilioModule } from './twilio/twilio.module';

@Module({
  imports: [TwilioModule, ElevenLabsModule],
  exports: [TwilioModule, ElevenLabsModule],
})
export class ProvidersModule {}