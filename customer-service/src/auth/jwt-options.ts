import { ConfigService } from '@nestjs/config';

export const customerJwtOptions = { issuer: 'wancom-customer', audience: 'wancom-android' };

export function customerJwtSecret(config: ConfigService) {
  const secret = config.get<string>('JWT_SECRET');
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes');
  }
  return secret;
}
