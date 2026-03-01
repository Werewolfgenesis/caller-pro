import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Request } from 'express';
import { AuthContext } from './auth-context.interface';
import { SupabaseService } from '../supabase/supabase.service';

@Injectable()
export class JwtSupabaseGuard implements CanActivate {
  private readonly logger = new Logger(JwtSupabaseGuard.name);
  private jwks?: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly configService: ConfigService,
    private readonly supabaseService: SupabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const token = this.extractBearer(request.headers.authorization);

    const issuer = this.getRequiredEnv('SUPABASE_JWT_ISSUER');
    const audience =
      this.configService.get<string>('SUPABASE_JWT_AUDIENCE') ?? 'authenticated';

    const jwks = this.getJwks(issuer);
    let userId = '';

    try {
      const { payload } = await jwtVerify(token, jwks, {
        issuer,
        audience,
      });
      if (!payload.sub) {
        throw new UnauthorizedException('JWT missing subject');
      }
      userId = payload.sub;
    } catch (error) {
      this.logger.warn(`JWT verification failed: ${(error as Error).message}`);
      throw new UnauthorizedException('Invalid Supabase JWT');
    }

    const profile = await this.supabaseService.getProfileByUserId(userId);
    if (!profile?.organization_id) {
      throw new UnauthorizedException('Profile missing or organization not found');
    }

    const authContext: AuthContext = {
      userId,
      organizationId: profile.organization_id,
      role: profile.role,
    };
    request.authContext = authContext;

    return true;
  }

  private getJwks(issuer: string): ReturnType<typeof createRemoteJWKSet> {
    if (!this.jwks) {
      const base = issuer.endsWith('/') ? issuer : `${issuer}/`;
      const jwksUrl = new URL('.well-known/jwks.json', base);
      this.jwks = createRemoteJWKSet(jwksUrl);
    }
    return this.jwks;
  }

  private extractBearer(header?: string): string {
    if (!header) {
      throw new UnauthorizedException('Missing Authorization header');
    }
    const [prefix, token] = header.split(' ');
    if (prefix !== 'Bearer' || !token) {
      throw new UnauthorizedException('Invalid Authorization header');
    }
    return token;
  }

  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new UnauthorizedException(`Missing required env: ${key}`);
    }
    return value;
  }
}
