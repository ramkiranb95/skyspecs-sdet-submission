import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsDateString, IsEnum } from 'class-validator';
import { InputType, Field } from '@nestjs/graphql';
import { DataSource } from '@prisma/client';

@InputType()
export class CreateInspectionDto {
  @ApiProperty({ example: '2024-06-01' })
  @IsDateString()
  @Field()
  date!: string;

  @ApiPropertyOptional({ example: 'John Doe' })
  @IsString()
  @IsOptional()
  @Field({ nullable: true })
  inspectorName?: string;

  @ApiProperty({ enum: DataSource, example: DataSource.DRONE })
  @IsEnum(DataSource)
  @Field()
  dataSource!: DataSource;

  @ApiPropertyOptional({ example: 'https://storage.example.com/pkg.zip' })
  @IsString()
  @IsOptional()
  @Field({ nullable: true })
  rawPackageUrl?: string;

  @ApiProperty({ example: 'seed-turbine' })
  @IsString()
  @IsNotEmpty()
  @Field()
  turbineId!: string;
}
