import { ArrayMaxSize, IsArray, IsMongoId, IsNumber, IsOptional, IsString, IsUrl, Length, MaxLength, Min } from 'class-validator';

export class CreateProductDto {
  @IsString()
  @Length(2, 120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;

  @IsMongoId()
  categoryId: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUrl({}, { each: true })
  images?: string[];
}
