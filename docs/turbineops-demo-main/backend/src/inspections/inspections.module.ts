import { Module } from '@nestjs/common';
import { InspectionsService } from './inspections.service';
import { InspectionsController } from './inspections.controller';
import { InspectionsResolver } from './inspections.resolver';

@Module({
  providers: [InspectionsService, InspectionsResolver],
  controllers: [InspectionsController],
  exports: [InspectionsService],
})
export class InspectionsModule {}
