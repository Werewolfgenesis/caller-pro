import { Injectable, Logger } from '@nestjs/common';

export interface VoiceAIProvider {
  createRealtimeSession(callSessionId: string): Promise<string>;
  sendAudioChunk(sessionId: string, audioChunk: Buffer): Promise<void>;
  closeSession(sessionId: string): Promise<void>;
}

@Injectable()
export class StubVoiceAIProvider implements VoiceAIProvider {
  private readonly logger = new Logger(StubVoiceAIProvider.name);

  async createRealtimeSession(callSessionId: string): Promise<string> {
    this.logger.log(`Stub Voice AI session for call ${callSessionId}`);
    // TODO: ElevenLabs realtime session integration in future.
    return `voice-stub-${callSessionId}`;
  }

  async sendAudioChunk(sessionId: string, _audioChunk: Buffer): Promise<void> {
    this.logger.debug(`Stub Voice AI audio chunk for session ${sessionId}`);
    // TODO: ElevenLabs streaming integration in future.
  }

  async closeSession(sessionId: string): Promise<void> {
    this.logger.log(`Stub Voice AI close session ${sessionId}`);
    // TODO: ElevenLabs session close integration in future.
  }
}
