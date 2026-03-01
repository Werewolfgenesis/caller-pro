import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CallsModule } from './calls/calls.module';
import { HealthController } from './health.controller';
import { ProvidersModule } from './providers/providers.module';
import { RealtimeModule } from './realtime/realtime.module';
import { StateMachineModule } from './state-machine/state-machine.module';
import { SupabaseModule } from './supabase/supabase.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
    }),
    SupabaseModule,
    AuthModule,
    StateMachineModule,
    ProvidersModule,
    RealtimeModule,
    CallsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}