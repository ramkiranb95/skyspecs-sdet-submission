import { Injectable, NotFoundException } from '@nestjs/common';
import { FindingCategory, Priority } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MongoService } from '../mongo/mongo.service';

@Injectable()
export class RepairPlansService {
  private sseClients = new Set<(data: string) => void>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly mongo: MongoService,
  ) {}

  registerSseClient(send: (data: string) => void) {
    this.sseClients.add(send);
    return () => this.sseClients.delete(send);
  }

  private broadcastPlanGenerated(inspectionId: string, priority: Priority, total: number) {
    const payload = JSON.stringify({ inspectionId, priority, total, at: new Date().toISOString() });
    for (const send of this.sseClients) {
      send(payload);
    }
  }

  private computePriority(maxSeverity: number): Priority {
    if (maxSeverity >= 5) return Priority.HIGH;
    if (maxSeverity >= 3) return Priority.MEDIUM;
    return Priority.LOW;
  }

  private applySeverityRule(category: FindingCategory, notes: string | null, severity: number): number {
    if (category === FindingCategory.BLADE_DAMAGE && (notes ?? '').toLowerCase().includes('crack')) {
      return Math.max(4, severity);
    }
    return severity;
  }

  async generate(inspectionId: string) {
    const inspection = await this.prisma.inspection.findUnique({
      where: { id: inspectionId },
      include: { findings: true },
    });
    if (!inspection) throw new NotFoundException(`Inspection ${inspectionId} not found`);

    const adjusted = inspection.findings.map((f) => ({
      ...f,
      severity: this.applySeverityRule(f.category, f.notes, f.severity),
    }));

    const total = adjusted.reduce((sum, f) => sum + Number(f.estimatedCost), 0);
    const maxSeverity = adjusted.length > 0 ? Math.max(...adjusted.map((f) => f.severity)) : 0;
    const priority = this.computePriority(maxSeverity);

    const plan = await this.prisma.repairPlan.upsert({
      where: { inspectionId },
      update: { priority, totalEstimatedCost: total, snapshotJson: adjusted },
      create: { inspectionId, priority, totalEstimatedCost: total, snapshotJson: adjusted },
    });

    this.broadcastPlanGenerated(inspectionId, priority, total);

    await this.mongo.log({
      kind: 'PLAN_GENERATED',
      inspectionId,
      payload: { priority, total },
      at: new Date(),
    });

    return plan;
  }

  async findAll() {
    return this.prisma.repairPlan.findMany({
      include: {
        inspection: { include: { turbine: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(inspectionId: string) {
    const plan = await this.prisma.repairPlan.findUnique({ where: { inspectionId } });
    if (!plan) throw new NotFoundException(`Repair plan for inspection ${inspectionId} not found`);
    return plan;
  }
}
