export interface ElevenLabsTranscriptEvent {
  callSessionId: string;
  text: string;
  confidence: number;
  isFinal: boolean;
}

export interface ElevenLabsInstructionPayload {
  text: string;
  state: string;
}
