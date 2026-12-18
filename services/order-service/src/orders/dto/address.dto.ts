import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

export class AddressDto {
  @IsString() @Length(2, 100) fullName: string;
  @IsString() @Length(3, 200) line1: string;
  @IsString() @Length(2, 100) city: string;
  @IsString() @Length(2, 56) country: string;
  @IsString() @IsNotEmpty() @Matches(/^\+?[0-9 ()-]{7,20}$/, { message: 'phone must be a valid phone number' })
  phone: string;
}
