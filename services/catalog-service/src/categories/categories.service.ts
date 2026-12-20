import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { slugify } from '../shared-in-service/utils/slugify';
import { CreateCategoryDto } from './dto/create-category.dto';
import { Category, CategoryDocument } from './schemas/category.schema';

@Injectable()
export class CategoriesService {
  constructor(@InjectModel(Category.name) private readonly categories: Model<CategoryDocument>) {}

  findAll() {
    return this.categories.find().sort({ name: 1 });
  }

  findById(id: string) {
    return this.categories.findById(id);
  }

  findBySlug(slug: string) {
    return this.categories.findOne({ slug: slug.toLowerCase() });
  }

  async create(dto: CreateCategoryDto) {
    try {
      return await this.categories.create({ name: dto.name, slug: slugify(dto.name), description: dto.description ?? '' });
    } catch (err: any) {
      if (err?.code === 11000) throw new ConflictException('A category with this name already exists');
      throw err;
    }
  }

  /** Used by the seed script: creates the category once, never duplicates it. */
  upsert(name: string, description: string) {
    const slug = slugify(name);
    return this.categories.findOneAndUpdate(
      { slug },
      { $set: { description }, $setOnInsert: { name, slug } }, // seed keeps the description up to date
      { upsert: true, new: true },
    );
  }
}
