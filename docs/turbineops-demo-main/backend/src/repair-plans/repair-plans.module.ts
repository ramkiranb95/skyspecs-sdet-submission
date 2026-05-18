import { Module } from '@nestjs/common';
import { RepairPlansService } from './repair-plans.service';
import { RepairPlansController } from './repair-plans.controller';
import { RepairPlansResolver } from './repair-plans.resolver';

@Module({
  providers: [RepairPlansService, RepairPlansResolver],
  controllers: [RepairPlansController],
})
export class RepairPlansModule {}
