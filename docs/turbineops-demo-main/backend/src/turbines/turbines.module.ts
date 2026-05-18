import { Module } from '@nestjs/common';
import { TurbinesService } from './turbines.service';
import { TurbinesController } from './turbines.controller';
import { TurbinesResolver } from './turbines.resolver';

@Module({
  providers: [TurbinesService, TurbinesResolver],
  controllers: [TurbinesController],
  exports: [TurbinesService],
})
export class TurbinesModule {}
