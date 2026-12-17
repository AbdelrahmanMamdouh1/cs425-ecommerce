// BASE FILE — do not modify.
// Mongoose plugin: JSON responses expose "id" (string) instead of "_id" and hide "__v".
import { Schema } from 'mongoose';

export function idPlugin(schema: Schema): void {
  const transform = (_doc: unknown, ret: Record<string, any>) => {
    if (ret._id !== undefined) {
      ret.id = String(ret._id);
      delete ret._id;
    }
    delete ret.__v;
    return ret;
  };
  schema.set('toJSON', { virtuals: false, versionKey: false, transform });
  schema.set('toObject', { virtuals: false, versionKey: false, transform });
}
