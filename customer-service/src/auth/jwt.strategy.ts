import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { customerJwtOptions, customerJwtSecret } from './jwt-options';

export type CustomerJwt = {
  sub: number;
  sid: string;
  role: 'customer';
  type: 'access';
  exp: number;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService, private readonly prisma: PrismaService) {
    super({
      ...customerJwtOptions,
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: customerJwtSecret(config),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: CustomerJwt) {
    if (payload.type !== 'access' || payload.role !== 'customer' || !Number.isSafeInteger(payload.exp) ||
        !Number.isSafeInteger(payload.sub) || payload.sub <= 0 || typeof payload.sid !== 'string') {
      throw new UnauthorizedException('Invalid token claims');
    }
    const session = await this.prisma.customerAuthSession.findFirst({
      where: {
        id: payload.sid,
        customerId: payload.sub,
        expiresAt: { gt: new Date() },
        customer: { passwordHash: { not: null } },
      },
      select: { id: true, customer: { select: { username: true } } },
    });
    if (!session) throw new UnauthorizedException('Session is unavailable');
    return { ...payload, username: session.customer.username };
  }
}
