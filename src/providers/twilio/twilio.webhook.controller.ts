import { Body, Controller, Header, Post } from '@nestjs/common';
import { SupabaseService } from '../../supabase/supabase.service';
import { TwilioService } from './twilio.service';

interface TwilioStatusPayload {
  CallSid?: string;
  CallStatus?: string;
  callSessionId?: string;
}

@Controller('twilio')
export class TwilioWebhookController {
  constructor(
    private readonly twilioService: TwilioService,
    private readonly supabaseService: SupabaseService,
  ) {}

  @Post('voice')
  @Header('Content-Type', 'text/xml')
  voice(@Body() body: Record<string, string>): string {
    const callSessionId = body.callSessionId ?? 'unknown';
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<Response>',
      '<Say language="bg-BG">Свързване на разговорната сесия.</Say>',
      '<Pause length="1"/>',
      '<!-- TODO: Add <Connect><Stream> for Twilio Media Streams bridge -->',
      `<Say>Session ${callSessionId}</Say>`,
      '</Response>',
    ].join('');
  }

  @Post('status')
  async status(@Body() payload: TwilioStatusPayload): Promise<{ ok: true }> {
    const twilioStatus = (payload.CallStatus ?? '').toLowerCase();
    const isTerminal = ['completed', 'canceled', 'failed', 'busy', 'no-answer'].includes(
      twilioStatus,
    );

    if (!isTerminal) {
      return { ok: true };
    }

    const callSessionId =
      payload.callSessionId ??
      (payload.CallSid ? this.twilioService.getCallSessionId(payload.CallSid) : undefined);
    if (!callSessionId) {
      return { ok: true };
    }

    await this.supabaseService.updateCallSessionById(callSessionId, {
      status: 'ENDED',
      current_state: 'END',
      ended_at: new Date().toISOString(),
    });

    return { ok: true };
  }
}
