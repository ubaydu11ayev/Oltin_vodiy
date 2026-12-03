import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/realtime',
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    this.logger.debug(`WS connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`WS disconnected: ${client.id}`);
  }

  @SubscribeMessage('join')
  handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { branchId?: string; doctorId?: string; department?: string },
  ) {
    if (payload?.branchId) client.join(`branch:${payload.branchId}`);
    if (payload?.doctorId) client.join(`doctor:${payload.doctorId}`);
    if (payload?.department) client.join(`department:${payload.department}`);
    return { joined: true };
  }

  emitQueueUpdate(data: { branchId: string; doctorId?: string | null; department?: string | null; payload: unknown }) {
    if (!this.server) return;
    this.server.to(`branch:${data.branchId}`).emit('queue:updated', data.payload);
    if (data.doctorId) {
      this.server.to(`doctor:${data.doctorId}`).emit('queue:updated', data.payload);
    }
    if (data.department) {
      this.server.to(`department:${data.department}`).emit('queue:updated', data.payload);
    }
  }

  emitReferralCreated(toDoctorId: string | null | undefined, branchId: string, payload: unknown) {
    if (!this.server) return;
    this.server.to(`branch:${branchId}`).emit('referral:created', payload);
    if (toDoctorId) {
      this.server.to(`doctor:${toDoctorId}`).emit('referral:created', payload);
    }
  }

  emitLabResultReady(branchId: string, visitId: string, payload: unknown) {
    if (!this.server) return;
    this.server.to(`branch:${branchId}`).emit('lab:result_ready', { visitId, ...((payload as object) || {}) });
  }

  emitPaymentCompleted(branchId: string, visitId: string, payload: unknown) {
    if (!this.server) return;
    this.server.to(`branch:${branchId}`).emit('payment:completed', { visitId, ...((payload as object) || {}) });
  }
}

