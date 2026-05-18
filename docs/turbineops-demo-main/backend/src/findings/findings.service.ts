import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { FindingCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFindingDto } from './dto/create-finding.dto';
import { UpdateFindingDto } from './dto/update-finding.dto';

@Injectable()
export class FindingsService {
  constructor(private readonly prisma: PrismaService) {}

  private applySeverityRule(category: FindingCategory, notes: string | undefined, severity: number): number {
    if (category === FindingCategory.BLADE_DAMAGE && (notes ?? '').toLowerCase().includes('crack')) {
      if (severity < 4) {
        throw new BadRequestException(
          'BLADE_DAMAGE findings with "crack" in notes must have severity >= 4',
        );
      }
    }
    return severity;
  }

  findAllByInspection(inspectionId: string, search?: string) {
    return this.prisma.finding.findMany({
      where: {
        inspectionId,
        ...(search && {
          notes: { contains: search, mode: 'insensitive' },
        }),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const finding = await this.prisma.finding.findUnique({ where: { id } });
    if (!finding) throw new NotFoundException(`Finding ${id} not found`);
    return finding;
  }

  async create(dto: CreateFindingDto) {
    const inspection = await this.prisma.inspection.findUnique({
      where: { id: dto.inspectionId },
    });
    if (!inspection) throw new NotFoundException(`Inspection ${dto.inspectionId} not found`);

    const severity = this.applySeverityRule(dto.category, dto.notes, dto.severity);

    return this.prisma.finding.create({
      data: {
        category: dto.category,
        severity,
        estimatedCost: dto.estimatedCost,
        notes: dto.notes,
        inspectionId: dto.inspectionId,
      },
    });
  }

  async update(id: string, dto: UpdateFindingDto) {
    const existing = await this.findOne(id);

    const category = dto.category ?? existing.category;
    const notes = dto.notes !== undefined ? dto.notes : existing.notes ?? undefined;
    const severity = dto.severity !== undefined
      ? this.applySeverityRule(category, notes, dto.severity)
      : existing.severity;

    return this.prisma.finding.update({
      where: { id },
      data: {
        ...(dto.category && { category: dto.category }),
        severity,
        ...(dto.estimatedCost !== undefined && { estimatedCost: dto.estimatedCost }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.finding.delete({ where: { id } });
    return true;
  }
}
