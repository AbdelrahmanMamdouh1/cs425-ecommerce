import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';

export class AddressDto {
  @IsString() @IsNotEmpty() @MaxLength(100) fullName: string;
  @IsString() @IsNotEmpty() @MaxLength(200) line1: string;
  @IsString() @IsNotEmpty() @MaxLength(100) city: string;
  @IsString() @IsNotEmpty() @MaxLength(60) country: string;
  // Optional "+", then 8 to 15 digits, e.g. +201000000000
  @Matches(/^\+?\d{8,15}$/, { message: 'phone must be 8-15 digits, optionally starting with +' })
  phone: string;
}
