import { Module } from '@nestjs/common';
import { FindingsService } from './findings.service';
import { FindingsController } from './findings.controller';
import { FindingsResolver } from './findings.resolver';

@Module({
  providers: [FindingsService, FindingsResolver],
  controllers: [FindingsController],
  exports: [FindingsService],
})
export class FindingsModule {}
