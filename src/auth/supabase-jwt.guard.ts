import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { Request } from 'express';
import { SupabaseService } from '../supabase/supabase.service';
import { RequestUser } from './auth.types';

@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  private jwksCache?: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly configService: ConfigService,
    private readonly supabaseService: SupabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;
    const allowBypass =
      this.configService.get<string>('ALLOW_DEV_BYPASS_AUTH') === 'true';

    if (!authHeader && allowBypass) {
      request.user = {
        userId: this.configService.get<string>('DEV_BYPASS_USER_ID') ?? 'dev-user',
        orgId: this.configService.get<string>('DEV_BYPASS_ORG_ID') ?? 'dev-org',
        role: this.configService.get<string>('DEV_BYPASS_ROLE') ?? 'consultant',
      };
      return true;
    }

    const token = this.extractBearer(authHeader);
    const payload = await this.verifyToken(token);
    const userId = payload.sub;
    if (!userId) {
      throw new UnauthorizedException('Supabase JWT has no subject');
    }

    const profile = await this.supabaseService.getProfileByUserId(userId);
    if (!profile?.organization_id) {
      throw new UnauthorizedException('No profile found for authenticated user');
    }

    const requestUser: RequestUser = {
      userId,
      orgId: profile.organization_id,
      role: profile.role ?? 'consultant',
    };
    request.user = requestUser;
    return true;
  }

  private extractBearer(header?: string): string {
    if (!header) {
      throw new UnauthorizedException('Missing Authorization header');
    }

    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Invalid Authorization header format');
    }

    return token;
  }

  private async verifyToken(token: string): Promise<{ sub?: string }> {
    const jwtSecret = this.configService.get<string>('SUPABASE_JWT_SECRET');
    const audience =
      this.configService.get<string>('SUPABASE_JWT_AUDIENCE') ?? 'authenticated';
    const issuer = this.configService.get<string>('SUPABASE_JWT_ISSUER');

    if (jwtSecret) {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(jwtSecret), {
        issuer,
        audience,
      });
      return { sub: payload.sub };
    }

    const jwks = this.getJwks();
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience,
    });
    return { sub: payload.sub };
  }

  private getJwks(): ReturnType<typeof createRemoteJWKSet> {
    if (this.jwksCache) {
      return this.jwksCache;
    }

    const explicit = this.configService.get<string>('SUPABASE_JWT_JWKS_URL');
    const supabaseUrl = this.configService.get<string>('SUPABASE_URL');
    const jwksUrl = explicit ?? this.deriveJwksUrl(supabaseUrl);
    if (!jwksUrl) {
      throw new UnauthorizedException(
        'Missing SUPABASE_JWT_JWKS_URL or SUPABASE_URL for JWT verification',
      );
    }

    this.jwksCache = createRemoteJWKSet(new URL(jwksUrl));
    return this.jwksCache;
  }

  private deriveJwksUrl(supabaseUrl?: string): string | null {
    if (!supabaseUrl) {
      return null;
    }

    const base = supabaseUrl.endsWith('/') ? supabaseUrl.slice(0, -1) : supabaseUrl;
    return `${base}/auth/v1/.well-known/jwks.json`;
  }
}
