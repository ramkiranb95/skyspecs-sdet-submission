import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { FindingCategory, Priority } from '@prisma/client';
import { RepairPlansService } from './repair-plans.service';
import { PrismaService } from '../prisma/prisma.service';
import { MongoService } from '../mongo/mongo.service';

const mockPrisma = {
  inspection: { findUnique: jest.fn() },
  repairPlan: { upsert: jest.fn() },
};
const mockMongo = { log: jest.fn() };

describe('RepairPlansService — unit', () => {
  let service: RepairPlansService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RepairPlansService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: MongoService, useValue: mockMongo },
      ],
    }).compile();
    service = module.get(RepairPlansService);
  });

  // ── priority computation ──────────────────────────────────────────────────
  describe('computePriority', () => {
    const cases: [number, Priority][] = [
      [5, Priority.HIGH],
      [7, Priority.HIGH],
      [3, Priority.MEDIUM],
      [4, Priority.MEDIUM],
      [0, Priority.LOW],
      [2, Priority.LOW],
    ];
    it.each(cases)('maxSeverity %i → %s', (sev, expected) => {
      // access private via bracket notation
      expect((service as any).computePriority(sev)).toBe(expected);
    });
  });

  // ── severity rule (snapshot adjustment) ──────────────────────────────────
  describe('applySeverityRule', () => {
    it('raises BLADE_DAMAGE+crack severity to 4 when below 4', () => {
      const result = (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'has crack here', 2);
      expect(result).toBe(4);
    });

    it('keeps severity unchanged when already >= 4 for BLADE_DAMAGE+crack', () => {
      const result = (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'crack detected', 6);
      expect(result).toBe(6);
    });

    it('does not raise severity for BLADE_DAMAGE without crack', () => {
      const result = (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, 'surface wear', 2);
      expect(result).toBe(2);
    });

    it('does not raise severity for other categories with crack in notes', () => {
      const result = (service as any).applySeverityRule(FindingCategory.LIGHTNING, 'crack visible', 1);
      expect(result).toBe(1);
    });

    it('handles null notes safely', () => {
      const result = (service as any).applySeverityRule(FindingCategory.BLADE_DAMAGE, null, 2);
      expect(result).toBe(2);
    });
  });

  // ── generate ─────────────────────────────────────────────────────────────
  describe('generate', () => {
    it('throws NotFoundException when inspection does not exist', async () => {
      mockPrisma.inspection.findUnique.mockResolvedValue(null);
      await expect(service.generate('nonexistent-id')).rejects.toThrow(NotFoundException);
    });

    it('upserts plan and returns it with correct priority', async () => {
      const findings = [
        { category: FindingCategory.BLADE_DAMAGE, notes: 'crack', severity: 2, estimatedCost: 1000 },
        { category: FindingCategory.LIGHTNING, notes: null, severity: 3, estimatedCost: 500 },
      ];
      mockPrisma.inspection.findUnique.mockResolvedValue({ id: 'ins-1', findings });
      const expectedPlan = { id: 'plan-1', priority: Priority.MEDIUM };
      mockPrisma.repairPlan.upsert.mockResolvedValue(expectedPlan);

      const result = await service.generate('ins-1');

      // BLADE_DAMAGE+crack severity 2 → boosted to 4; LIGHTNING severity 3 → max is 4 → MEDIUM
      expect(mockPrisma.repairPlan.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({ priority: Priority.MEDIUM, totalEstimatedCost: 1500 }),
        }),
      );
      expect(mockMongo.log).toHaveBeenCalledWith(expect.objectContaining({ kind: 'PLAN_GENERATED' }));
      expect(result).toBe(expectedPlan);
    });

    it('assigns HIGH priority when max severity >= 5', async () => {
      const findings = [
        { category: FindingCategory.EROSION, notes: null, severity: 5, estimatedCost: 2000 },
      ];
      mockPrisma.inspection.findUnique.mockResolvedValue({ id: 'ins-2', findings });
      mockPrisma.repairPlan.upsert.mockResolvedValue({ priority: Priority.HIGH });

      await service.generate('ins-2');

      expect(mockPrisma.repairPlan.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({ priority: Priority.HIGH }),
        }),
      );
    });

    it('assigns LOW priority when inspection has no findings', async () => {
      mockPrisma.inspection.findUnique.mockResolvedValue({ id: 'ins-3', findings: [] });
      mockPrisma.repairPlan.upsert.mockResolvedValue({ priority: Priority.LOW });

      await service.generate('ins-3');

      expect(mockPrisma.repairPlan.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          update: expect.objectContaining({ priority: Priority.LOW, totalEstimatedCost: 0 }),
        }),
      );
    });
  });
});
