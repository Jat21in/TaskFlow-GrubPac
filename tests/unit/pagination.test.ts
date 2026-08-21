import { getPagination, buildPaginationMetadata } from '../../src/utils/pagination';

describe('Pagination Unit Tests', () => {
  describe('getPagination', () => {
    it('should default to page 1, limit 10, skip 0', () => {
      const result = getPagination({});
      expect(result).toEqual({
        page: 1,
        limit: 10,
        skip: 0,
        take: 10,
      });
    });

    it('should correctly calculate skip for page 3 with limit 20', () => {
      const result = getPagination({ page: 3, limit: 20 });
      expect(result).toEqual({
        page: 3,
        limit: 20,
        skip: 40,
        take: 20,
      });
    });

    it('should clamp limit to max 100', () => {
      const result = getPagination({ page: 1, limit: 500 });
      expect(result.limit).toBe(100);
      expect(result.take).toBe(100);
    });

    it('should clamp invalid or negative page numbers to 1', () => {
      const result = getPagination({ page: -5, limit: 10 });
      expect(result.page).toBe(1);
      expect(result.skip).toBe(0);
    });
  });

  describe('buildPaginationMetadata', () => {
    it('should build accurate pagination metadata', () => {
      const meta = buildPaginationMetadata(45, 2, 10);
      expect(meta).toEqual({
        total: 45,
        page: 2,
        limit: 10,
        totalPages: 5,
      });
    });

    it('should return at least 1 totalPage for 0 records', () => {
      const meta = buildPaginationMetadata(0, 1, 10);
      expect(meta.totalPages).toBe(1);
    });
  });
});

