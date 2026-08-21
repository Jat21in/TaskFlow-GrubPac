import { registerSchema, loginSchema, refreshSchema } from '../../src/controllers/auth.controller';

describe('Auth Validation Schemas', () => {
  describe('registerSchema', () => {
    it('should validate valid registration input', () => {
      const validData = {
        email: 'test@example.com',
        password: 'ValidPassword123!',
        name: 'John Doe',
        organizationName: 'Acme Corp',
        organizationSlug: 'acme-corp',
      };

      const result = registerSchema.safeParse(validData);
      expect(result.success).toBe(true);
    });

    it('should reject invalid email', () => {
      const invalidData = {
        email: 'not-an-email',
        password: 'ValidPassword123!',
        name: 'John Doe',
        organizationName: 'Acme Corp',
        organizationSlug: 'acme-corp',
      };

      const result = registerSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
    });

    it('should reject short password (< 8 chars)', () => {
      const invalidData = {
        email: 'test@example.com',
        password: '123',
        name: 'John Doe',
        organizationName: 'Acme Corp',
        organizationSlug: 'acme-corp',
      };

      const result = registerSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
    });

    it('should reject invalid organization slug format', () => {
      const invalidData = {
        email: 'test@example.com',
        password: 'ValidPassword123!',
        name: 'John Doe',
        organizationName: 'Acme Corp',
        organizationSlug: 'Acme Corp Invalid Slug!',
      };

      const result = registerSchema.safeParse(invalidData);
      expect(result.success).toBe(false);
    });
  });

  describe('loginSchema', () => {
    it('should accept valid login input', () => {
      const valid = {
        email: 'user@example.com',
        password: 'password123',
      };
      expect(loginSchema.safeParse(valid).success).toBe(true);
    });

    it('should reject missing password', () => {
      const invalid = {
        email: 'user@example.com',
        password: '',
      };
      expect(loginSchema.safeParse(invalid).success).toBe(false);
    });
  });

  describe('refreshSchema', () => {
    it('should require refreshToken', () => {
      expect(refreshSchema.safeParse({ refreshToken: 'some-token' }).success).toBe(true);
      expect(refreshSchema.safeParse({ refreshToken: '' }).success).toBe(false);
    });
  });
});

