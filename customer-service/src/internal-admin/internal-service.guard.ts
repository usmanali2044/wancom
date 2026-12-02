import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

@Injectable()
export class InternalServiceGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext) {
    const expected = this.config.get<string>('INTERNAL_SERVICE_SECRET');
    const supplied = context.switchToHttp().getRequest().headers['x-service-secret'];
    if (!expected || typeof supplied !== 'string') throw new UnauthorizedException('Invalid service credential');
    const a = Buffer.from(expected);
    const b = Buffer.from(supplied);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException('Invalid service credential');
    return true;
  }
}
