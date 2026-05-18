import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsDateString, IsString, IsEnum } from 'class-validator';
import { InputType, Field } from '@nestjs/graphql';
import { DataSource } from '@prisma/client';

@InputType()
export class FilterInspectionDto {
  @ApiPropertyOptional({ example: '2024-01-01' })
  @IsDateString()
  @IsOptional()
  @Field({ nullable: true })
  dateFrom?: string;

  @ApiPropertyOptional({ example: '2024-12-31' })
  @IsDateString()
  @IsOptional()
  @Field({ nullable: true })
  dateTo?: string;

  @ApiPropertyOptional({ example: 'seed-turbine' })
  @IsString()
  @IsOptional()
  @Field({ nullable: true })
  turbineId?: string;

  @ApiPropertyOptional({ enum: DataSource })
  @IsEnum(DataSource)
  @IsOptional()
  @Field({ nullable: true })
  dataSource?: DataSource;
}
