import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsNumber } from 'class-validator';
import { InputType, Field, Float } from '@nestjs/graphql';

@InputType()
export class CreateTurbineDto {
  @ApiProperty({ example: 'T-1000' })
  @IsString()
  @IsNotEmpty()
  @Field()
  name!: string;

  @ApiPropertyOptional({ example: 'SkyGen' })
  @IsString()
  @IsOptional()
  @Field({ nullable: true })
  manufacturer?: string;

  @ApiPropertyOptional({ example: 2.5 })
  @IsNumber()
  @IsOptional()
  @Field(() => Float, { nullable: true })
  mwRating?: number;

  @ApiPropertyOptional({ example: 12.98 })
  @IsNumber()
  @IsOptional()
  @Field(() => Float, { nullable: true })
  lat?: number;

  @ApiPropertyOptional({ example: 77.59 })
  @IsNumber()
  @IsOptional()
  @Field(() => Float, { nullable: true })
  lng?: number;
}
