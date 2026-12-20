import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ShippingMethod } from './schemas/shipping-method.schema';

// The methods every environment must have. Seeded at start-up.
export const DEFAULT_METHODS: ShippingMethod[] = [
  { code: 'STANDARD', name: 'Standard delivery', price: 50, etaDays: 5 },
  { code: 'EXPRESS', name: 'Express delivery', price: 120, etaDays: 2 },
  { code: 'PICKUP', name: 'Store pickup', price: 0, etaDays: 1 },
];

@Injectable()
export class ShippingMethodsService implements OnModuleInit {
  private readonly logger = new Logger(ShippingMethodsService.name);

  constructor(@InjectModel(ShippingMethod.name) private readonly model: Model<ShippingMethod>) {}

  // Runs once when the module starts: "upsert" = update if the code exists, insert otherwise,
  // so restarting the service never creates duplicates.
  async onModuleInit(): Promise<void> {
    try {
      await this.model.bulkWrite(
        DEFAULT_METHODS.map((m) => ({
          updateOne: { filter: { code: m.code }, update: { $set: m }, upsert: true },
        })),
      );
      this.logger.log(`Seeded ${DEFAULT_METHODS.length} shipping methods`);
    } catch (error) {
      // Do not crash the service if the database is not reachable yet; /health shows "down".
      this.logger.error(`Seeding shipping methods failed: ${(error as Error).message}`);
    }
  }

  /** C13 — all methods, cheapest first. */
  async findAll() {
    const methods = await this.model.find().sort({ price: 1 }).exec();
    // Return only the contract fields (no id / timestamps).
    return methods.map(({ code, name, price, etaDays }) => ({ code, name, price, etaDays }));
  }

  findByCode(code: string) {
    return this.model.findOne({ code: code.toUpperCase() }).exec();
  }
}
