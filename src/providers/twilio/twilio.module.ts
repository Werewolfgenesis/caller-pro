import { Module } from '@nestjs/common';
import { SupabaseModule } from '../../supabase/supabase.module';
import { TwilioService } from './twilio.service';
import { TwilioStreamGateway } from './twilio.stream.gateway';
import { TwilioWebhookController } from './twilio.webhook.controller';

@Module({
  imports: [SupabaseModule],
  providers: [TwilioService, TwilioStreamGateway],
  controllers: [TwilioWebhookController],
  exports: [TwilioService],
})
export class TwilioModule {}
