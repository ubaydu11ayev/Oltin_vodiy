import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

describe('CryptoService', () => {
  let service: CryptoService;

  beforeEach(() => {
    const config = new ConfigService({
      ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      HASH_HMAC_KEY: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    });
    service = new CryptoService(config);
  });

  it('encrypts and decrypts sensitive passport data round-trip', () => {
    const plain = 'AA1234567';
    const encrypted = service.encrypt(plain);
    expect(encrypted).not.toEqual(plain);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(service.decrypt(encrypted)).toEqual(plain);
  });

  it('produces deterministic normalized HMAC hashes for duplicate detection', () => {
    expect(service.hmacHash(' aa1234567 ')).toEqual(service.hmacHash('AA1234567'));
  });
});

