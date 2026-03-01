import { Injectable, Logger } from '@nestjs/common';

export interface TelephonyProvider {
  startOutboundCall(toPhoneNumber: string, callSessionId: string): Promise<string>;
  endCall(providerCallId: string): Promise<void>;
  transferToHuman(providerCallId: string, humanPhoneNumber: string): Promise<void>;
}

@Injectable()
export class StubTelephonyProvider implements TelephonyProvider {
  private readonly logger = new Logger(StubTelephonyProvider.name);

  async startOutboundCall(toPhoneNumber: string, callSessionId: string): Promise<string> {
    this.logger.log(
      `Stub outbound call requested to ${toPhoneNumber} for session ${callSessionId}`,
    );
    // TODO: Twilio integration in future.
    return `stub-${callSessionId}`;
  }

  async endCall(providerCallId: string): Promise<void> {
    this.logger.log(`Stub end call for providerCallId=${providerCallId}`);
    // TODO: Twilio integration in future.
  }

  async transferToHuman(
    providerCallId: string,
    humanPhoneNumber: string,
  ): Promise<void> {
    this.logger.log(
      `Stub transfer call ${providerCallId} to human ${humanPhoneNumber}`,
    );
    // TODO: Twilio integration in future.
  }
}
