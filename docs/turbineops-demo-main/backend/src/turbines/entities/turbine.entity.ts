import { ObjectType, Field, ID, Float } from '@nestjs/graphql';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

@ObjectType()
export class TurbineEntity {
  @ApiProperty()
  @Field(() => ID)
  id!: string;

  @ApiProperty({ example: 'T-1000' })
  @Field()
  name!: string;

  @ApiPropertyOptional({ example: 'SkyGen' })
  @Field({ nullable: true })
  manufacturer?: string;

  @ApiPropertyOptional({ example: 2.5 })
  @Field(() => Float, { nullable: true })
  mwRating?: number;

  @ApiPropertyOptional({ example: 12.98 })
  @Field(() => Float, { nullable: true })
  lat?: number;

  @ApiPropertyOptional({ example: 77.59 })
  @Field(() => Float, { nullable: true })
  lng?: number;

  @ApiProperty()
  @Field()
  createdAt!: Date;

  @ApiProperty()
  @Field()
  updatedAt!: Date;
}
