import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsNumber, IsEnum, Min, Max } from 'class-validator';
import { InputType, Field, Float, Int } from '@nestjs/graphql';
import { FindingCategory } from '@prisma/client';
import { registerEnumType } from '@nestjs/graphql';

registerEnumType(FindingCategory, { name: 'FindingCategory' });

@InputType()
export class CreateFindingDto {
  @ApiProperty({ enum: FindingCategory, example: FindingCategory.BLADE_DAMAGE })
  @IsEnum(FindingCategory)
  @Field(() => FindingCategory)
  category!: FindingCategory;

  @ApiProperty({ example: 3, minimum: 1, maximum: 5 })
  @IsNumber()
  @Min(1)
  @Max(5)
  @Field(() => Int)
  severity!: number;

  @ApiProperty({ example: 5000.0 })
  @IsNumber()
  @Field(() => Float)
  estimatedCost!: number;

  @ApiPropertyOptional({ example: 'crack found on leading edge' })
  @IsString()
  @IsOptional()
  @Field({ nullable: true })
  notes?: string;

  @ApiProperty({ example: 'inspection-id-here' })
  @IsString()
  @IsOptional()
  @Field()
  inspectionId!: string;
}
