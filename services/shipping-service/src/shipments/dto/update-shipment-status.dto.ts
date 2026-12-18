import { IsOptional, IsString, MaxLength } from 'class-validator';

// Body of PATCH /shipments/:id/status → { "status": "in_transit", "note": "Left Cairo hub" }.
// "status" is declared here so the global ValidationPipe (whitelist) accepts it;
// the real check of its value is done by ShipmentStatusPipe on @Body('status').
export class UpdateShipmentStatusDto {
  @IsString() status: string;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}
