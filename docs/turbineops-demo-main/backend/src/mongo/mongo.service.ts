import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { MongoClient, Db } from 'mongodb';

export interface InspectionLog {
  kind: 'INSPECTION_CREATED' | 'INSPECTION_UPDATED' | 'INSPECTION_DELETED' | 'PLAN_GENERATED';
  inspectionId: string;
  turbineId?: string;
  payload?: Record<string, unknown>;
  at: Date;
}

@Injectable()
export class MongoService implements OnModuleInit, OnModuleDestroy {
  private client!: MongoClient;
  private db: Db | null = null;
  private readonly logger = new Logger(MongoService.name);

  async onModuleInit() {
    const url = process.env.MONGO_URL ?? 'mongodb://localhost:27017';
    const dbName = process.env.MONGO_DB ?? 'turbineops';
    try {
      this.client = new MongoClient(url);
      await this.client.connect();
      this.db = this.client.db(dbName);
      this.logger.log('MongoDB connected');
    } catch (err) {
      this.logger.warn(`MongoDB unavailable: ${(err as Error).message}`);
    }
  }

  async onModuleDestroy() {
    await this.client?.close();
  }

  async log(entry: InspectionLog): Promise<void> {
    if (!this.db) return;
    try {
      await this.db.collection('inspection_logs').insertOne(entry);
    } catch (err) {
      this.logger.warn(`Mongo log failed: ${(err as Error).message}`);
    }
  }
}
