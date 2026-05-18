import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from '@prisma/client';
import { InspectionsService } from './inspections.service';
import { PrismaService } from '../prisma/prisma.service';
import { MongoService } from '../mongo/mongo.service';

const mockPrisma = {
  turbine: { findUnique: jest.fn() },
  inspection: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
};
const mockMongo = { log: jest.fn() };

describe('InspectionsService — unit', () => {
  let service: InspectionsService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        InspectionsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: MongoService, useValue: mockMongo },
      ],
    }).compile();
    service = module.get(InspectionsService);
  });

  // ── create ────────────────────────────────────────────────────────────────
  describe('create', () => {
    const dto = {
      turbineId: 't-1',
      date: '2024-06-01',
      inspectorName: 'Alice',
      dataSource: DataSource.DRONE,
    };

    it('throws NotFoundException when turbine does not exist', async () => {
      mockPrisma.turbine.findUnique.mockResolvedValue(null);
      await expect(service.create(dto)).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException when an inspection already exists on that date for that turbine', async () => {
      mockPrisma.turbine.findUnique.mockResolvedValue({ id: 't-1', name: 'WT-01' });
      mockPrisma.inspection.findFirst.mockResolvedValue({ id: 'existing' }); // overlap
      await expect(service.create(dto)).rejects.toThrow(ConflictException);
    });

    it('creates inspection and logs to MongoDB when no overlap', async () => {
      mockPrisma.turbine.findUnique.mockResolvedValue({ id: 't-1', name: 'WT-01' });
      mockPrisma.inspection.findFirst.mockResolvedValue(null);
      const created = { id: 'ins-1', turbineId: 't-1', dataSource: DataSource.DRONE, date: new Date() };
      mockPrisma.inspection.create.mockResolvedValue(created);

      const result = await service.create(dto);

      expect(result).toBe(created);
      expect(mockMongo.log).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'INSPECTION_CREATED', inspectionId: 'ins-1' }),
      );
    });
  });

  // ── update overlap check ──────────────────────────────────────────────────
  describe('update', () => {
    it('throws ConflictException when updated date conflicts with another inspection', async () => {
      const existing = { id: 'ins-1', turbineId: 't-1', date: new Date('2024-05-01') };
      mockPrisma.inspection.findUnique
        .mockResolvedValueOnce({ ...existing, turbine: {} }) // findOne call
        .mockResolvedValueOnce(existing);                    // overlap check fetch
      mockPrisma.inspection.findFirst.mockResolvedValue({ id: 'ins-other' }); // conflict

      await expect(service.update('ins-1', { date: '2024-06-01' })).rejects.toThrow(ConflictException);
    });

    it('updates and logs INSPECTION_UPDATED on success', async () => {
      const existing = { id: 'ins-1', turbineId: 't-1', date: new Date('2024-05-01') };
      mockPrisma.inspection.findUnique
        .mockResolvedValueOnce({ ...existing, turbine: {} })
        .mockResolvedValueOnce(existing);
      mockPrisma.inspection.findFirst.mockResolvedValue(null);
      const updated = { ...existing, inspectorName: 'Bob', turbine: {} };
      mockPrisma.inspection.update.mockResolvedValue(updated);

      const result = await service.update('ins-1', { inspectorName: 'Bob' });

      expect(result).toBe(updated);
      expect(mockMongo.log).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'INSPECTION_UPDATED', inspectionId: 'ins-1' }),
      );
    });
  });

  // ── remove ────────────────────────────────────────────────────────────────
  describe('remove', () => {
    it('throws NotFoundException when inspection does not exist', async () => {
      mockPrisma.inspection.findUnique.mockResolvedValue(null);
      await expect(service.remove('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('deletes and logs INSPECTION_DELETED', async () => {
      const ins = { id: 'ins-1', turbineId: 't-1', turbine: {} };
      mockPrisma.inspection.findUnique.mockResolvedValue(ins);
      mockPrisma.inspection.delete.mockResolvedValue({});

      expect(await service.remove('ins-1')).toBe(true);
      expect(mockMongo.log).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'INSPECTION_DELETED', inspectionId: 'ins-1' }),
      );
    });
  });
});
