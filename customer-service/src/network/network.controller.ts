import { Body, Controller, ForbiddenException, Headers, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { NetworkService } from './network.service';

type RadiusAttributes = Record<string, { value?: unknown[] }>;

function attribute(body: RadiusAttributes, name: string) {
  const value = body?.[name]?.value?.[0];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

function octets(body: RadiusAttributes, direction: 'Input' | 'Output') {
  const low = attribute(body, `Acct-${direction}-Octets`) ?? '0';
  const high = attribute(body, `Acct-${direction}-Gigawords`) ?? '0';
  if (!/^\d{1,10}$/.test(low) || !/^\d{1,10}$/.test(high)) return 'invalid';
  return ((BigInt(high) << 32n) + BigInt(low)).toString();
}

@Controller('internal/radius')
export class NetworkController {
  constructor(private readonly network: NetworkService, private readonly config: ConfigService) {}

  private checkSecret(supplied?: string) {
    const expected = Buffer.from(this.config.get<string>('RADIUS_BRIDGE_SECRET') ?? '');
    const actual = Buffer.from(supplied ?? '');
    if (expected.length < 32 || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new ForbiddenException();
    }
  }

  @Post('authorize')
  @HttpCode(200)
  async authorize(@Headers('x-radius-bridge-secret') secret: string, @Body() body: RadiusAttributes) {
    this.checkSecret(secret);
    const result = await this.network.authorize({
      username: attribute(body, 'User-Name'),
      password: attribute(body, 'User-Password'),
      mac: attribute(body, 'Calling-Station-Id'),
    });
    if (!result.accepted) throw new UnauthorizedException();

    return {
      'reply:Session-Timeout': { op: ':=', value: [result.sessionTimeout] },
      'reply:Mikrotik-Rate-Limit': { op: ':=', value: [result.rateLimit] },
      ...(result.staticIp ? { 'reply:Framed-IP-Address': { op: ':=', value: [result.staticIp] } } : {}),
    };
  }

  @Post('account')
  @HttpCode(204)
  async account(@Headers('x-radius-bridge-secret') secret: string, @Body() body: RadiusAttributes) {
    this.checkSecret(secret);
    const status = attribute(body, 'Acct-Status-Type');
    if (['Accounting-On', 'Accounting-Off', '7', '8'].includes(status ?? '')) return;

    await this.network.account({
      status,
      username: attribute(body, 'User-Name'),
      nasIp: attribute(body, 'NAS-IP-Address') ?? attribute(body, 'NAS-IPv6-Address'),
      framedIp: attribute(body, 'Framed-IP-Address'),
      sessionId: attribute(body, 'Acct-Session-Id'),
      delay: attribute(body, 'Acct-Delay-Time'),
      duration: attribute(body, 'Acct-Session-Time'),
      inputOctets: octets(body, 'Input'),
      outputOctets: octets(body, 'Output'),
    });
  }
}
