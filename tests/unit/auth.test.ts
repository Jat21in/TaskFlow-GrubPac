import { hashPassword, verifyPassword } from '../../src/utils/password';
import { generateTokens, hashToken, verifyAccessToken } from '../../src/utils/tokens';
import { Role } from '@prisma/client';
import { UnauthorizedError } from '../../src/utils/errors';

describe('Auth Unit Tests', () => {
  describe('Password Hashing (bcrypt cost 12)', () => {
    it('should hash a password and verify successfully', async () => {
      const password = 'SuperSecretPassword123!';
      const hash = await hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash).not.toBe(password);
      expect(hash.startsWith('$2b$12$')).toBe(true);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);

      const isInvalid = await verifyPassword('WrongPassword123!', hash);
      expect(isInvalid).toBe(false);
    });
  });

  describe('Token Generation & Verification', () => {
    const payload = {
      userId: 'user-1234',
      orgId: 'org-5678',
      role: Role.ORG_ADMIN,
      email: 'admin@acme.com',
    };

    it('should generate valid access and refresh tokens', () => {
      const tokens = generateTokens(payload);

      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
      expect(typeof tokens.refreshToken).toBe('string');
      expect(tokens.refreshToken.length).toBe(80); // 40 bytes in hex = 80 chars
    });

    it('should verify and decode access token accurately', () => {
      const tokens = generateTokens(payload);
      const decoded = verifyAccessToken(tokens.accessToken);

      expect(decoded.userId).toBe(payload.userId);
      expect(decoded.orgId).toBe(payload.orgId);
      expect(decoded.role).toBe(payload.role);
      expect(decoded.email).toBe(payload.email);
    });

    it('should throw UnauthorizedError on invalid token signature', () => {
      expect(() => {
        verifyAccessToken('invalid.token.signature');
      }).toThrow(UnauthorizedError);
    });

    it('should deterministically generate SHA-256 token hash', () => {
      const rawToken = 'random_refresh_token_string_abc123';
      const hash1 = hashToken(rawToken);
      const hash2 = hashToken(rawToken);

      expect(hash1).toBe(hash2);
      expect(hash1.length).toBe(64); // SHA-256 hex string is 64 chars
    });
  });
});

