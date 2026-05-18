import { Test } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FindingCategory } from '@prisma/client';
import { FindingsService } from './findings.service';
import { PrismaService } from '../prisma/prisma.service';

const mockPrisma = {
  finding: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  inspection: { findUnique: jest.fn() },
};

describe('FindingsService — unit', () => {
  let service: FindingsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        FindingsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();
    service = module.get(FindingsService);
  });

  // ── severity rule ─────────────────────────────────────────────────────────
  describe('applySeverityRule', () => {
    it('throws BadRequestException for BLADE_DAMAGE+crack with severity < 4', () => {
      expect(() =>
        (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'shows crack', 3),
      ).toThrow(BadRequestException);
    });

    it('allows BLADE_DAMAGE+crack when severity is exactly 4', () => {
      expect(() =>
        (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'crack', 4),
      ).not.toThrow();
    });

    it('allows BLADE_DAMAGE+crack when severity > 4', () => {
      expect(() =>
        (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'crack', 5),
      ).not.toThrow();
    });

    it('allows BLADE_DAMAGE without crack at any severity', () => {
      expect(() =>
        (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'surface wear', 1),
      ).not.toThrow();
    });

    it('allows other categories with crack at any severity', () => {
      expect(() =>
        (service as any).applySeverityRule(FindingCategory.EROSION, 'crack in coating', 1),
      ).not.toThrow();
    });
  });

  // ── create ────────────────────────────────────────────────────────────────
  describe('create', () => {
    it('throws NotFoundException when inspection does not exist', async () => {
      mockPrisma.inspection.findUnique.mockResolvedValue(null);
      await expect(
        service.create({ inspectionId: 'x', category: FindingCategory.EROSION, severity: 2, estimatedCost: 100 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException for BLADE_DAMAGE+crack severity < 4', async () => {
      mockPrisma.inspection.findUnique.mockResolvedValue({ id: 'ins-1' });
      await expect(
        service.create({ inspectionId: 'ins-1', category: FindingCategory.BLADE_DAMAGE, notes: 'crack', severity: 2, estimatedCost: 500 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('creates finding when all rules pass', async () => {
      mockPrisma.inspection.findUnique.mockResolvedValue({ id: 'ins-1' });
      const created = { id: 'f-1', severity: 4 };
      mockPrisma.finding.create.mockResolvedValue(created);

      const result = await service.create({
        inspectionId: 'ins-1',
        category: FindingCategory.BLADE_DAMAGE,
        notes: 'crack detected',
        severity: 4,
        estimatedCost: 1200,
      });

      expect(result).toBe(created);
      expect(mockPrisma.finding.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ severity: 4 }) }),
      );
    });
  });

  // ── findOne ───────────────────────────────────────────────────────────────
  describe('findOne', () => {
    it('throws NotFoundException when finding does not exist', async () => {
      mockPrisma.finding.findUnique.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns finding when found', async () => {
      const finding = { id: 'f-1' };
      mockPrisma.finding.findUnique.mockResolvedValue(finding);
      expect(await service.findOne('f-1')).toBe(finding);
    });
  });

  // ── remove ────────────────────────────────────────────────────────────────
  describe('remove', () => {
    it('returns true after deletion', async () => {
      mockPrisma.finding.findUnique.mockResolvedValue({ id: 'f-1' });
      mockPrisma.finding.delete.mockResolvedValue({});
      expect(await service.remove('f-1')).toBe(true);
    });
  });
});
