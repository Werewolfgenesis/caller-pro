import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Socket } from 'socket.io';

@WebSocketGateway({
  path: '/twilio/stream',
  transports: ['websocket'],
})
export class TwilioStreamGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(TwilioStreamGateway.name);

  handleConnection(client: Socket): void {
    this.logger.debug(`Twilio stream connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`Twilio stream disconnected: ${client.id}`);
  }
}
