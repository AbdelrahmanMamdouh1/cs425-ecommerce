import { ArrayMaxSize, IsArray, IsMongoId } from 'class-validator';

/** Body of POST /internal/products/batch (contract C2). */
export class BatchIdsDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsMongoId({ each: true })
  ids: string[];
}
