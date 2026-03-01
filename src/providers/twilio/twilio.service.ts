import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TwilioService {
  private readonly logger = new Logger(TwilioService.name);
  private readonly callSidToSessionId = new Map<string, string>();

  constructor(private readonly configService: ConfigService) {}

  async startOutboundCall(
    toPhone: string,
    fromNumber: string,
    webhookUrl: string,
    statusCallbackUrl: string,
    callSessionId: string,
  ): Promise<string> {
    const accountSid = this.configService.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN');
    if (!accountSid || !authToken) {
      const stub = `twilio-mock-${callSessionId}`;
      this.callSidToSessionId.set(stub, callSessionId);
      this.logger.warn('Twilio credentials are missing, returning stub providerCallId');
      return stub;
    }

    const payload = new URLSearchParams({
      To: toPhone,
      From: fromNumber,
      Url: `${webhookUrl}?callSessionId=${encodeURIComponent(callSessionId)}`,
      StatusCallback: `${statusCallbackUrl}?callSessionId=${encodeURIComponent(callSessionId)}`,
      StatusCallbackMethod: 'POST',
      StatusCallbackEvent: 'initiated ringing answered completed',
    });

    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: payload,
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Twilio startOutboundCall failed: ${response.status} ${body}`);
    }

    const json = (await response.json()) as { sid: string };
    this.callSidToSessionId.set(json.sid, callSessionId);
    return json.sid;
  }

  async endCall(providerCallId: string): Promise<void> {
    await this.updateCall(providerCallId, {
      Status: 'completed',
    });
  }

  async transferCall(providerCallId: string, destinationPhoneOrSip: string): Promise<void> {
    const twiml = `<Response><Dial>${destinationPhoneOrSip}</Dial></Response>`;
    await this.updateCall(providerCallId, {
      Twiml: twiml,
    });
  }

  getCallSessionId(providerCallId: string): string | undefined {
    return this.callSidToSessionId.get(providerCallId);
  }

  private async updateCall(
    providerCallId: string,
    patch: Record<string, string>,
  ): Promise<void> {
    const accountSid = this.configService.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN');
    if (!accountSid || !authToken) {
      this.logger.warn(`Twilio credentials missing, skipping update for ${providerCallId}`);
      return;
    }

    const payload = new URLSearchParams(patch);
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls/${providerCallId}.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: payload,
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Twilio call update failed: ${response.status} ${body}`);
    }
  }
}
